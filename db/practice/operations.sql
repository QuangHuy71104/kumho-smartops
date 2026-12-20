-- Cargo and charter assignments share the same shifts as the workforce calendar.
create temporary table jobs on commit drop as
select s.id,s.starts_at as at_time, s.ends_at, v.*,p.name as owner,
 c.id as customer,c.display_name,jsonb_build_object('name',c.display_name,'phone',c.contact_phone,'email',c.contact_email) as contact,
 row_number() over(order by s.starts_at,n) as j
from driver_shifts s join crew v on v.driver_key=s.driver_id
join lateral (select name from personnel where branch=v.branch and role='dispatcher' order by i limit 1) p on true
join customers c on c.id='KH-'||(10400+(s.starts_at::date-current_date+30)*8+n)
where n between 45 and 52 and (n>48 or starts_at<now()+interval '48 hours');
-- Each corporate account retains a named point of contact for orders and charters.
update customers c set customer_type='Doanh nghiệp',
 display_name='Công ty TNHH '||(array['Thương mại','Dịch vụ','Sản xuất','Phân phối'])[1+x.j%4]||' '||
 split_part(x.display_name,' ',2)||' '||split_part(x.display_name,' ',3)
from jobs x where x.customer=c.id and c.auth_user_id is null and x.j%2=0;
update jobs x set display_name=c.display_name from customers c where c.id=x.customer;
insert into transport_orders(id,organization_id,customer_id,customer_name,service_type,cargo_type,origin,destination,
 distance_label,created_at,pickup_window,sla_deadline,sla_state,status,package_count,weight_kg,assignee,note,record_source,contact,branch_id)
select 'DH-'||to_char(at_time,'YYMMDD')||'-'||(3000+j),'KSO-TRANSPORT',customer,display_name,
 (array['Hàng ghép liên tỉnh','Nguyên chuyến','Last-mile'])[1+j%3],
 (array['Linh kiện điện tử','Sách và văn phòng phẩm','Hàng gia dụng','Vải cuộn'])[1+j%4],
 'Kho Sóng Thần',(array['Kho Biên Hòa','Kho Thủ Đức','Kho Bình Tân','Kho Tân Uyên'])[n-44],
 (18+n%4*9)||' km',at_time-interval '2 days',to_char(at_time,'DD/MM/YYYY · HH24:MI'),ends_at+interval '2 hours',
 'Trong SLA',case when ends_at<now() then 'Hoàn tất' when at_time<now() then 'Đang vận chuyển' else 'Đã xác nhận' end,
 4+j%22,80+j%13*55,name,'Kiểm đếm theo phiếu giao nhận · '||plate,'operator',contact,branch
from jobs where n<=48;
insert into contract_requests(id,title,customer_group_type,passenger_count,vehicle_type,vehicle_count,start_date,end_date,
 pickup_point,destination,status,account_owner,estimated_value,created_label,record_source,contact,branch_id,created_at)
select 'HĐ-'||to_char(at_time,'YY')||'-'||(4000+j),
 (array['Đưa đón hội nghị','Tham quan nhà máy','Đón đoàn công tác','Tham quan trong ngày'])[n-48]||' · '||display_name,
 (array['Đoàn thể','Doanh nghiệp','Nhóm khách'])[1+j%3],12+j%17,'Xe 29 chỗ',1,at_time::date,at_time::date,
 'Bến xe Miền Đông Mới',(array['TP. Biên Hòa','Thủ Dầu Một','Dĩ An','Quận 1, TP.HCM'])[n-48],
 case when at_time<now()+interval '10 days' then 'Đã xác nhận' else (array['Đang khảo sát','Chờ báo giá','Đã gửi báo giá'])[1+j%3] end,
 owner,2400000+j%10*120000,to_char(at_time-interval '50 days','DD/MM/YYYY · HH24:MI'),'operator',contact,branch,at_time-interval '50 days'
from jobs where n>48;
insert into dispatch_tasks(id,organization_id,service_date,shift,time_range,dispatch_type,route_code,origin,destination,
 vehicle_id,driver_id,vehicle_display,driver_display,capacity_label,used_capacity,total_capacity,capacity_unit,status,risk_level,note,branch_id)
select 'DP-'||j,'KSO-TRANSPORT',at_time::date,'Ca sáng','07:00 – 15:00',case when n<=48 then 'Hàng hóa' else 'Xe hợp đồng' end,
 coalesce(o.id,h.id),coalesce(o.origin,h.pickup_point),coalesce(o.destination,h.destination),
 plate,driver_key,plate,name,capacity,coalesce(o.weight_kg,h.passenger_count),case when n<=48 then 2500 else 29 end,
 case when n<=48 then 'kg' else 'ghế' end,case when ends_at<now() then 'Hoàn tất' when at_time<now() then 'Đang chạy' else 'Sẵn sàng' end,
 'Ổn định','Điều phối viên · '||owner,branch
from jobs x left join transport_orders o on o.customer_id=x.customer
left join contract_requests h on h.id='HĐ-'||to_char(at_time,'YY')||'-'||(4000+j) and h.status='Đã xác nhận'
where o.id is not null or h.id is not null;
insert into invoices(id,customer_id,customer_name,reference_code,service_type,amount,due_date,original_status,manually_paid,paid_at,created_at,branch_id)
select 'HD-'||(80000+j),customer,display_name,coalesce(o.id,h.id),case when n<=48 then 'Hàng hóa' else 'Xe hợp đồng' end,
 coalesce(h.estimated_value,180000+o.weight_kg*1200),at_time::date+7,
 case when j%8<>0 then 'Đã thanh toán' when at_time::date+7<current_date then 'Quá hạn' else 'Chờ thanh toán' end,
 j%8<>0,case when j%8<>0 then ends_at end,at_time,branch from jobs x left join transport_orders o on o.customer_id=x.customer
 left join contract_requests h on h.id='HĐ-'||to_char(at_time,'YY')||'-'||(4000+j)
where ends_at<=now();

insert into maintenance_orders(id,vehicle_id,vehicle_name,job_name,status,priority,due_date,due_odometer_km,current_odometer_km,
 daily_distance_km,remaining_km,technician_team,workshop_bay,duration_label)
select 'BD-'||to_char(current_date,'YYYY')||'-'||(8000+n),v.id,v.name,
 (array['Kiểm tra má phanh','Thay dầu động cơ','Cân chỉnh lốp','Vệ sinh điều hòa','Kiểm tra hệ thống điện'])[1+n%5],
 case when n>52 then 'Đang thực hiện' when n%3=0 then 'Hoàn tất' else 'Đã lên lịch' end,
 case when n>52 then 'Cao' else 'Trung bình' end,
 current_date+case when n>52 then 0 when n%3=0 then -(1+n%15) else n+2 end,
 odometer_km+service_remaining_km,odometer_km,f.km,service_remaining_km,'Tổ kỹ thuật '||(1+n%4),'Khoang '||(1+n%4),'2 giờ'
from vehicles v join fleet f on f.plate=v.id;
insert into maintenance_checklist_items(maintenance_order_id,item_code,item_label,default_completed,is_completed,completed_at,sort_order)
select id,'kt-'||k,label,done,done,case when done then least(now(),due_date+time '10:00') end,k
from maintenance_orders cross join (values(1,'Tiếp nhận và kiểm tra tổng thể'),(2,'Đo thông số kỹ thuật'),(3,'Thay vật tư theo phiếu'),(4,'Chạy thử và nghiệm thu')) a(k,label)
cross join lateral (select status='Hoàn tất' or (status='Đang thực hiện' and k<=2) as done) b;
insert into maintenance_schedule(schedule_date,time_label,title,technician_team,sort_order,branch_id)
select m.due_date,'08:00',m.job_name||' · '||m.vehicle_id,m.technician_team,row_number() over(order by due_date,id),'XUONG-THU-DUC' from maintenance_orders m;

insert into parcel_waybills(code,trip_id,sender,sender_phone,recipient,recipient_phone,contents,weight,charge,cod,stage,created_at,delivered_at)
select 'VD'||(700000+seq),code,display_name,contact_phone,p.name,p.phone,
 (array['Tài liệu','Quần áo','Đồ gia dụng'])[1+seq%3],1+seq%9,40000+10000*(seq%9),case when seq%4=0 then 250000 else 0 end,
 case when finish<now()-interval '1 day' then 'settled' when finish<now() then 'delivered' when start_at<now() then 'loaded' else 'received' end,
 placed,case when finish<now() then finish end from sales s join people p on p.i=2001+seq%380
where g between -20 and 1 and k=1 and not cancelled and bus%2=0;
insert into trip_incidents(trip_id,description,resolution,created_at,closed_at)
select code,'Điều chỉnh điểm dừng do ùn tắc','Đã liên hệ hành khách và thống nhất điểm dừng',start_at,finish
from plan where bus=4 and finish<now() and g%4=0;

insert into cash_sessions(cashier,opening,opened_at,closed_at,branch_id)
select distinct cashier,1000000,collected_at::date::timestamptz,
 case when collected_at::date<current_date then collected_at::date+time '23:59:59' end,s.branch
from sales s join ticket_bookings b on b.id=s.ref where b.payment_method='Tiền mặt' and b.collected_at is not null;
insert into cash_movements(session_id,amount,reason,booking_id,created_at)
select x.id,b.total_amount,'Thu vé tại quầy',b.id,b.collected_at from ticket_bookings b join sales s on b.id=s.ref
join cash_sessions x on x.cashier=s.cashier and x.opened_at::date=b.collected_at::date where b.payment_method='Tiền mặt';
update cash_sessions c set counted=opening+(select sum(amount) from cash_movements where session_id=c.id),
 accepted_by=case when closed_at<now()-interval '1 day' then p.uid end,
 accepted_at=case when closed_at<now()-interval '1 day' then closed_at+interval '10 min' end,note='Đối chiếu biên lai cuối ngày'
from personnel p where c.closed_at is not null and p.branch=c.branch_id and p.role='accountant';

insert into customer_support_requests(subject,message,contact_mode,topic,contact_name,contact_email,contact_phone,
 order_reference,travel_date,created_at,started_at,resolved_at,resolved_by,reply,replied_at,branch_id)
select title,body,'guest',topic,display_name,contact_email,contact_phone,ref,day,placed+interval '5 minutes',
 case when bus%4<>0 then placed+interval '8 minutes' end,case when g<0 then placed+interval '10 minutes' end,
 case when g<0 then cashier end,case when g<0 then answer end,case when g<0 then placed+interval '10 minutes' end,branch
from sales join (values(0,'booking','Xác nhận giờ xuất bến','Cho tôi hỏi thời gian cần có mặt tại quầy trước chuyến đi.','Vui lòng đến bến trước 30 phút.'),
 (1,'luggage','Quy cách gửi hành lý','Tôi có thêm một vali, xin hướng dẫn cách gửi.','Vui lòng đến quầy nhận thẻ hành lý trước khi lên xe.'),
 (2,'invoice','Thông tin xuất hóa đơn','Tôi cần bổ sung thông tin đơn vị thanh toán.','Quầy đã tiếp nhận yêu cầu bổ sung thông tin.'),
 (3,'transfer','Vị trí đón khách','Xin xác nhận điểm hẹn tại bến.','Vui lòng đến sảnh chính theo thông tin trên vé.'),
 (4,'payment','Tra cứu giao dịch','Nhờ kiểm tra biên nhận thanh toán của đơn.','Quầy đã đối chiếu số tiền và biên nhận.')) t(i,topic,title,body,answer) on i=seq%5
where k=2 and g between -8 and 3 and bus%3=0 and not unpaid and (g>=0 or bus%4<>0);
insert into fare_offers(code,starts,ends,percent,max_saving,min_spend,quota,enabled)
values ('DONGHANH',current_date-10,current_date+25,10,50000,200000,350,true),
 ('NHOM4',current_date,current_date+45,15,120000,600000,120,true),('MOINGAY',current_date-60,current_date-2,5,25000,150000,500,false);
insert into ops_history(actor,entity,item,action,description,happened_at)
select p.uid,'Chuyến xe',code,'Kết thúc chuyến',origin||' → '||destination,finish
from plan x join personnel p on p.driver_key=x.driver where finish<=now();
