insert into app_user_profiles(auth_user_id,email,display_name,phone,role,identity_provider,address,birth_date,gender,occupation,checkout_profile_confirmed)
select uid,email,name,phone,'customer','google',address,date '1970-01-01'+(i*89%13650),'undisclosed',
 (array['Kế toán','Kỹ sư','Kinh doanh','Giáo viên','Thiết kế'])[1+i%5],true from people where i between 201 and 2000 and i%3=0;
insert into customers(id,organization_id,display_name,customer_type,segment,risk_level,satisfaction,last_interaction,
 account_owner,service_preference,note,contact_email,contact_phone,contact_address,auth_user_id,branch_id,created_at)
select 'KH-'||(10000+i),'KSO-TRANSPORT',name,'Cá nhân','Mới','Thấp',0,'Đăng ký hồ sơ',
 'Bộ phận chăm sóc khách hàng',
 (array['Ghế đầu xe','Giường tầng dưới','Phòng riêng','Gần cửa lên xuống','Chuyến sáng'])[1+i%5],
 (array['Liên hệ trước khi xe đến','Nhận vé qua email','Ưu tiên nhận tin nhắn'])[1+i%3],
 email,phone,address,case when i%3=0 then uid end,case when i%2=0 then 'CN-BINH-TAN' else 'CN-THU-DUC' end,
 now()-interval '120 days' from people where i between 201 and 2000;
update customers c set account_owner=p.name from personnel p where p.branch=c.branch_id and p.role='ticket_agent'
 and p.i=(select min(i) from personnel where branch=c.branch_id and role='ticket_agent');
insert into customer_phone_numbers(phone,customer_id) select contact_phone,id from customers;
insert into customer_tags select id,case when auth_user_id is null then 'Đặt tại quầy' else 'Đặt trực tuyến' end from customers;

-- A sale covers one to three adjacent seats. Historical loads and advance purchase curves vary by departure.
create temporary table sales on commit drop as
with demand as (
 select p.*,t.ticket_price, (g+32)*36+bus as seq,
 greatest(1, floor(cap*case when g<0 or start_at<now() then (56+((g+32)*17+bus*13)%42)
 when g<3 then 35+bus%32 when g<10 then 22+bus%20 else 5+bus%11 end/100.0)::int) as occupied
 from plan p join ticket_trips t on t.id=code),
groups as (
 select d.*,k,case when seq%2=0 then 2 else 3 end as size,
 'BK-'||to_char(day,'YYYYMMDD')||'-'||bus||'-'||k as ref,
 201+(seq*83+k*317)%1800 as person,
 start_at>now()+interval '2 hours' and k=2 and seq%3=1 as unpaid,
 k=1 and seq%19=0 as cancelled,
 least(start_at-interval '3 hours',now()-interval '15 minutes')-(seq*3+k*29)%780*interval '1 minute' as placed
 from demand d cross join lateral generate_series(1,ceil(occupied::numeric/(case when seq%2=0 then 2 else 3 end))::int) k)
select g.*,c.id as customer,c.display_name,c.contact_email,c.contact_phone,c.auth_user_id,
 case when c.auth_user_id is not null then 'Website' when person%7=0 then 'Đại lý' when person%5=0 then 'Điện thoại' else 'Tại quầy' end as channel,
 case when unpaid then 'Chưa chọn' when c.auth_user_id is not null then 'Thẻ ngân hàng'
 when person%2=0 then 'Chuyển khoản' else 'Tiền mặt' end as method,
 least(size,occupied-(k-1)*size) as qty,sh.plate as shuttle,sh.driver_key as chauffeur,
 (select uid from personnel where branch=g.branch and role='ticket_agent' order by i limit 1) as cashier
from groups g join customers c on c.id='KH-'||(10000+person)
left join lateral (
 select plate,driver_key from crew v join driver_shifts s on s.driver_id=v.driver_key
 where n between 37 and 44 and v.branch=g.branch and s.starts_at<=g.start_at-interval '75 min'
 and s.ends_at>=g.start_at order by n limit 1
) sh on g.k=1 and g.outward and g.slot in (1,2) and not g.cancelled;
create index on sales(ref);

insert into ticket_bookings(id,trip_id,route_label,service_date,departure_time,total_amount,status,created_at,
 customer_name,customer_phone,booking_channel,payment_status,payment_method,customer_auth_user_id,customer_order_id,
 customer_email,customer_profile_id,collected_at,transfer_address,transfer_fee,shuttle_vehicle,shuttle_driver,pickup_at,shuttle_status,
 parcel_quantity,parcel_note,refund_status,refund_amount,refund_reference,refunded_at,refunded_by)
select ref,code,origin||' → '||destination,day,start_at::time,qty*ticket_price+case when shuttle is null then 0 else 30000 end,
 case when cancelled then 'Đã hủy' else 'Đã giữ chỗ' end,placed,display_name,contact_phone,channel,
 case when unpaid then 'Chưa thanh toán' else 'Đã thanh toán' end,method,auth_user_id,
 case when channel='Website' then 'DH-'||ref end,contact_email,customer,case when not unpaid then placed+interval '4 min' end,
 case when shuttle is not null then case when slot=1 then '12 Võ Văn Ngân, Thủ Đức, TP.HCM' else '18 Kinh Dương Vương, Bình Tân, TP.HCM' end end,
 case when shuttle is null then 0 else 30000 end,shuttle,chauffeur,case when shuttle is not null then start_at-interval '60 min' end,
 case when shuttle is not null then case when start_at-interval '60 min'<=now() then 'Đã đón' else 'Đã liên hệ' end end,
 case when person%11=0 then 1 else 0 end,case when person%11=0 then 'Vali có thẻ tên, để khoang sau' else '' end,
 case when cancelled then case when g>=0 then 'pending' else 'refunded' end end,
 case when cancelled and g<0 then qty*ticket_price end,case when cancelled and g<0 then 'HT-'||ref end,
 case when cancelled and g<0 then placed+interval '33 minutes' end,case when cancelled and g<0 then cashier end from sales;
insert into booking_seats(booking_id,seat_code,unit_price,checked_in_at,checked_in_by)
select ref,chr(65+j%cols)||lpad((1+j/cols)::text,2,'0'),ticket_price,
 case when start_at<=now() and not cancelled then start_at-interval '12 minutes' end,
 case when start_at<=now() and not cancelled then cashier end
from sales cross join lateral generate_series((k-1)*size,(k-1)*size+qty-1) j;
insert into trip_reserved_seats(trip_id,seat_code,reservation_type,booking_id)
select b.trip_id,s.seat_code,'booking',b.id from ticket_bookings b join booking_seats s on s.booking_id=b.id where b.status='Đã giữ chỗ';

insert into passenger_booking_orders(id,auth_user_id,customer_name,customer_phone,customer_email,status,payment_method,total_amount,created_at)
select customer_order_id,customer_auth_user_id,customer_name,customer_phone,customer_email,
 case when status='Đã hủy' then status when collected_at is null then 'Chờ thanh toán' else 'Đã xác nhận' end,
 payment_method,total_amount,created_at from ticket_bookings where customer_order_id is not null;
insert into passenger_booking_order_items(order_id,trip_id,route_label,service_date,departure_time,seat_codes,unit_price,line_total,created_at)
select b.customer_order_id,b.trip_id,b.route_label,b.service_date,b.departure_time,array_agg(s.seat_code),max(s.unit_price),
 b.total_amount,b.created_at from ticket_bookings b join booking_seats s on s.booking_id=b.id where b.customer_order_id is not null group by b.id;

insert into dispatch_tasks(id,organization_id,service_date,shift,time_range,dispatch_type,route_code,origin,destination,
 vehicle_id,driver_id,vehicle_display,driver_display,capacity_label,used_capacity,total_capacity,capacity_unit,status,risk_level,note,branch_id)
select 'DP-'||p.code,'KSO-TRANSPORT',day,case when period=0 then 'Ca sáng' else 'Ca tối' end,
 to_char(start_at,'HH24:MI')||' – '||to_char(finish,'HH24:MI'),'Chuyến cố định',route,origin,destination,
 plate,driver,plate,d.full_name,cap||' chỗ',(select count(*) from trip_reserved_seats where trip_id=p.code),cap,'ghế',
 case when finish<=now() then 'Hoàn tất' when start_at<=now() then 'Đang chạy' else 'Sẵn sàng' end,
 'Ổn định','Nhận xe trước 40 phút · '||p.code,branch from plan p join drivers d on d.id=p.driver;

insert into trip_costs(trip_id,category,amount,receipt,created_at)
select code,label,case when j=1 then km*4100 else 30000+(bus%7)*15000 end,
 'PC-'||code||'-'||j,finish from plan cross join (values(1,'Nhiên liệu'),(2,'Phí cầu đường')) t(j,label) where finish<now();
insert into trip_reviews(booking_id,scores,comment,created_at)
select ref,array[5,3+seq%3,4,4+seq%2,5]::smallint[],
 (array['Xe sạch, khởi hành đúng giờ','Nhân viên hướng dẫn rõ ràng','Cần thông báo điểm dừng sớm hơn'])[1+seq%3],finish+interval '1 hour'
from sales where finish<now()-interval '1 hour' and k=2;
insert into customer_service_feedback(transaction_key,customer_id,token_hash,issued_by,issued_at,expires_at,rating,rated_at)
select case when channel='Website' then 'ticket:DH-' else 'counter:' end||ref,customer,
 sha256(convert_to(gen_random_uuid()::text,'utf8')),cashier,finish,finish+interval '7 days',3+(seq+k)%3,finish+interval '1 hour'
from sales where finish<now()-interval '1 hour' and k<=3 and not cancelled;
update customers c set order_count=x.n,lifetime_value=x.val,last_interaction=to_char(x.last_sale,'DD/MM/YYYY')||' · Đặt vé',
 satisfaction=coalesce((select avg(rating) from customer_service_feedback where customer_id=c.id),0)
from (select customer_profile_id,count(*) n,sum(total_amount) filter(where collected_at is not null) val,max(created_at) last_sale
 from ticket_bookings where status='Đã giữ chỗ' group by 1) x where c.id=x.customer_profile_id;
