"use client";

import { bookingPath } from "../../../lib/booking-demo-path";
import { useRouter } from "next/navigation";
import PortalPageLink from "../../_components/PortalPageLink";
import AddressPicker, { type AddressSelection } from "../../_components/AddressPicker";
import CustomerPhoneLookup from "../../_components/CustomerPhoneLookup";
import recordStyles from "../../_components/PortalRecords.module.css";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { PARCEL_NOTE_MAX, PARCEL_QUANTITY_MAX, TRANSFER_ADDRESS_MAX, TRANSFER_ADDRESS_MIN, TRANSFER_FEE } from "../../../lib/passenger-services";
import { PHONE_PATTERN, mapPointHref, phoneLink, validPassengerName, validPassengerPhone, validStreetAddress } from "../../../lib/passenger-contact";
import { isCustomerContactLocked } from "../../../lib/customer-identity";
import { useStaffAccess } from "../../_components/access/StaffAccessProvider";
import { operatingDate, OPERATING_TIME_ZONE } from "../../_lib/operating-time";
import { SEAT_LAYOUTS, seatLayout } from "../_lib/seat-layout";
import SeatDeckPicker from "./SeatDeckPicker";
import {
  availableSeatCount,
  bookingForSeat,
  BOOKING_CHANNELS,
  formatDemoPrice,
  formatTravelDate,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  routeLabel,
  seatsFor,
  type BookingDetails,
  type DemoBooking,
  type TicketTrip,
  type TicketRoute,
} from "../_lib/ticket-data";
import styles from "../Tickets.module.css";

const INITIAL_BOOKING_DETAILS: BookingDetails = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  bookingChannel: "Tại quầy",
  paymentStatus: "Chưa thanh toán",
  paymentMethod: "Chưa chọn",
};

type HeldSeat = { code: string; trip: TicketTrip };
type BookingWorkspace = { bookings: DemoBooking[]; routes: TicketRoute[]; trips: TicketTrip[]; onlineBookingsUnavailable?: boolean };
const EMPTY_WORKSPACE: BookingWorkspace = { bookings: [], routes: [], trips: [] };

async function bookingRequest(method = "GET", data?: unknown, query = "") {
  const response = await fetch(bookingPath("/api/manager/bookings") + query, {
    method,
    cache: "no-store",
    ...(data ? { headers: { "content-type": "application/json" }, body: JSON.stringify(data) } : {}),
  });
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail ?? "Không thể tải dữ liệu bán vé.");
  return result;
}

function paymentLabel(booking: DemoBooking) {
  if (booking.refundStatus === "pending") return "Đang hoàn tiền";
  if (booking.refundStatus === "refunded") return "Vé đã hoàn tiền";
  if (booking.holdExpired) return "Hết hạn";
  if (booking.status === "Đã hủy" || booking.paymentStatus === "Đã thanh toán") return booking.paymentStatus;
  if (booking.onlineStatus === "review") return "Đang đối soát";
  if (booking.onlineStatus === "pending") return "Đang xử lý";
  if (booking.onlineStatus === "failed") return "Thanh toán chưa thành công";
  return booking.paymentStatus;
}

function bookingChannelLabel(booking: DemoBooking) {
  if (booking.holdExpiresAt) return "Đặt online · Tự động";
  return booking.bookingChannel === "Website" ? "Đặt online" : booking.bookingChannel;
}

function paymentMethodLabel(booking: DemoBooking) {
  const method = booking.paymentProvider ?? (booking.source === "vnpay" && booking.paymentMethod === "Ví điện tử"
    ? "VNPay" : booking.paymentMethod);
  return booking.source === "vnpay" ? `${method} (Sandbox)` : method;
}

type PassengerServices = Pick<BookingDetails, "transferAddress" | "transferPoint" | "parcelQuantity" | "parcelNote">;

function PassengerServicesFields({ details, onChange, editing = false, savedAddress }: {
  details: PassengerServices;
  onChange: (changes: PassengerServices) => void;
  editing?: boolean;
  savedAddress?: AddressSelection | null;
}) {
  const hasTransfer = details.transferAddress != null;
  return <>
    {editing ? null : <label>
      <span>Trung chuyển</span>
      <select value={hasTransfer ? "yes" : "no"} onChange={(event) => onChange({ transferAddress: event.target.value === "yes" ? "" : null, transferPoint: null })}>
        <option value="no">Không trung chuyển</option>
        <option value="yes">Có trung chuyển (+{formatDemoPrice(TRANSFER_FEE)})</option>
      </select>
    </label>}
    {hasTransfer ? <div className={styles.wideField}>
      <AddressPicker label="Địa chỉ trung chuyển *" minLength={TRANSFER_ADDRESS_MIN} maxLength={TRANSFER_ADDRESS_MAX}
        value={{ address: details.transferAddress ?? "", point: details.transferPoint ?? null }}
        onChange={({ address, point }) => onChange({ transferAddress: address, transferPoint: point })} />
      {savedAddress && <button type="button" onClick={() => onChange({ transferAddress: savedAddress.address, transferPoint: savedAddress.point })}>Dùng địa chỉ hồ sơ</button>}
    </div> : null}
    <label>
      <span>Số lượng đồ gửi</span>
      <input type="number" min={0} max={PARCEL_QUANTITY_MAX} step={1} value={details.parcelQuantity ?? 0}
        onChange={(event) => {
          const quantity = Number(event.target.value);
          onChange(quantity > 0 ? { parcelQuantity: quantity } : { parcelQuantity: 0, parcelNote: "" });
        }} />
    </label>
    {(details.parcelQuantity ?? 0) > 0 ? <label className={styles.wideField}>
      <span>Ghi chú đồ gửi</span>
      <textarea rows={2} maxLength={PARCEL_NOTE_MAX} value={details.parcelNote ?? ""}
        onChange={(event) => onChange({ parcelNote: event.target.value })} />
    </label> : null}
  </>;
}

function passengerInputsReady(details: Pick<BookingDetails, "customerName" | "customerPhone" | "transferAddress" | "parcelQuantity">, hasProfile = false) {
  const quantity = details.parcelQuantity ?? 0;
  return (hasProfile || validPassengerName(details.customerName) && validPassengerPhone(details.customerPhone))
    && (details.transferAddress == null || validStreetAddress(details.transferAddress, TRANSFER_ADDRESS_MIN))
    && Number.isInteger(quantity) && quantity >= 0 && quantity <= PARCEL_QUANTITY_MAX;
}

function bookingHref(booking: Pick<DemoBooking, "id" | "source">) {
  return `/ve-xe/danh-sach/${encodeURIComponent(booking.id)}${booking.source === "vnpay" ? "?nguon=vnpay" : ""}`;
}

export default function TicketBookingClient({ view = "trips", tripId, bookingId, source, initialSearch }: {
  view?: "trips" | "trip" | "bookings" | "booking";
  tripId?: string;
  bookingId?: string;
  source?: DemoBooking["source"];
  initialSearch?: { routeId: string; date: string };
}) {
  const router = useRouter();
  const { can } = useStaffAccess();
  const [workspace, setWorkspace] = useState(EMPTY_WORKSPACE);
  const canCreateBooking = can("booking:create");
  const canCancelBooking = can("booking:cancel");
  const canRecordPayment = can("booking:collect");
  const canRefund = can("booking:refund");
  const showLogistics = can("customer:read") || can("boarding:scan");
  const { bookings: visibleBookings, routes: ticketRoutes, trips: ticketTrips } = workspace;
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [routeDraft, setRouteDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");
  const [search, setSearch] = useState(initialSearch ?? null);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [bookingDetails, setBookingDetails] = useState<BookingDetails>(INITIAL_BOOKING_DETAILS);
  const [counterProfileId, setCounterProfileId] = useState<string>();
  const [counterAddress, setCounterAddress] = useState<AddressSelection | null>(null);
  const [page, setPage] = useState(1);
  const [historyDay, setHistoryDay] = useState("");
  const bookingQuery = view === "trips" ? "?view=trips" : tripId ? "?chuyen=" + encodeURIComponent(tripId)
    : bookingId ? "?ve=" + encodeURIComponent(bookingId) : historyDay ? "?ngay=" + historyDay : "";
  const [bookingSearch, setBookingSearch] = useState("");
  const [refundFilter, setRefundFilter] = useState<DemoBooking["refundStatus"]>();
  const [onlineOnly, setOnlineOnly] = useState(false);
  const selectedBooking = visibleBookings.find((booking) => booking.id === bookingId && (booking.source ?? "main") === (source ?? "main"));
  const [selectedHold, setSelectedHold] = useState<HeldSeat | null>(null);
  const [editingBooking, setEditingBooking] = useState<DemoBooking | null>(null);
  const cashOrder = selectedBooking?.source !== "vnpay" && selectedBooking?.paymentMethod === "Tiền mặt" ? selectedBooking.customerOrderId : undefined;
  const cashDue = cashOrder ? visibleBookings
    .filter((booking) => booking.source !== "vnpay" && booking.customerOrderId === cashOrder && booking.status === "Đã giữ chỗ" && booking.paymentStatus === "Chưa thanh toán")
    .reduce((total, booking) => total + booking.total, 0) : undefined;
  const [announcement, setAnnouncement] = useState("");
  const bookingDialogRef = useRef<HTMLDialogElement>(null);
  const defaultRoute = ticketTrips[0]?.routeId ?? ticketRoutes[0]?.id ?? "";
  const activeSearch = search ?? { routeId: defaultRoute, date: ticketTrips[0]?.date ?? operatingDate() };
  const matchingTrips = ticketTrips.filter((trip) => trip.routeId === activeSearch.routeId && trip.date === activeSearch.date);
  const selectedTrip = ticketTrips.find((trip) => trip.id === tripId);
  const selectedLayout = seatLayout(selectedTrip?.seatLayout);
  const selectedNoun = SEAT_LAYOUTS[selectedLayout].noun;
  const seats = selectedTrip ? seatsFor(selectedTrip) : [];
  const mainBookings = useMemo(() => visibleBookings.filter(({ source }) => source !== "vnpay"), [visibleBookings]);
  const contactReady = passengerInputsReady(bookingDetails, !!counterProfileId);
  const onlineCount = visibleBookings.filter((booking) => booking.bookingChannel === "Website").length;
  const filteredBookings = useMemo(() => {
    const keyword = bookingSearch.trim().toLocaleLowerCase("vi");
    return visibleBookings.filter((booking) => (!refundFilter || booking.refundStatus === refundFilter)
      && (!onlineOnly || booking.bookingChannel === "Website")
      && (!keyword || [
        booking.id, booking.customerName, booking.customerPhone, booking.routeLabel,
        booking.bookingChannel, bookingChannelLabel(booking), booking.customerOrderId ?? "", booking.customerEmail ?? "", paymentMethodLabel(booking),
        booking.customerContact?.name ?? "", booking.customerContact?.phone ?? "", booking.customerContact?.email ?? "",
      ].some((value) => value.toLocaleLowerCase("vi").includes(keyword))));
  }, [bookingSearch, onlineOnly, refundFilter, visibleBookings]);

  const pageSize = 25;
  const pages = Math.ceil(filteredBookings.length / pageSize);
  const currentPage = Math.min(page, Math.max(1, pages));
  const pageItems = filteredBookings.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    let active = true;
    void bookingRequest("GET", undefined, bookingQuery).then((result: BookingWorkspace) => {
      if (active) setWorkspace(result);
    }).catch(() => { if (active) setError("Không thể tải dữ liệu bán vé."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [bookingQuery]);

  async function reloadBookings() {
    setError("");
    setLoading(true);
    try {
      setWorkspace(await bookingRequest("GET", undefined, bookingQuery));
    } catch {
      setError("Không thể cập nhật danh sách vé. Hãy thử làm mới.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const dialog = bookingDialogRef.current;
    if (!dialog) return;
    if (selectedHold && !dialog.open) dialog.showModal();
    if (!selectedHold && dialog.open) dialog.close();
  }, [selectedHold]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const routeId = routeDraft || activeSearch.routeId;
    const date = dateDraft || activeSearch.date;
    const results = ticketTrips.filter((trip) => trip.routeId === routeId && trip.date === date);
    setSearch({ routeId, date });
    setAnnouncement(results.length > 0 ? `Đã tìm thấy ${results.length} chuyến phù hợp.` : "Không có chuyến phù hợp.");
  }

  function toggleSeat(code: string) {
    setSelectedSeats((current) => current.includes(code) ? current.filter((seat) => seat !== code) : current.length < 10 ? [...current, code] : current);
    setAnnouncement(`Đã cập nhật lựa chọn ghế ${code}.`);
  }

  async function confirmBooking() {
    if (!canCreateBooking) {
      setAnnouncement("Vai trò hiện tại không có quyền tạo đặt chỗ.");
      return;
    }
    if (!selectedTrip || selectedSeats.length === 0) {
      setAnnouncement("Hãy chọn ít nhất một ghế còn trống trước khi giữ chỗ.");
      return;
    }
    if (!contactReady) {
      setAnnouncement("Kiểm tra thông tin liên hệ, địa chỉ trung chuyển và số lượng đồ gửi.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const booking = await bookingRequest("POST", { ...bookingDetails, tripId: selectedTrip.id, seats: selectedSeats });
      setSelectedSeats([]);
      setBookingDetails(INITIAL_BOOKING_DETAILS);
      setCounterProfileId(undefined);
      setCounterAddress(null);
      router.push(bookingHref({ id: booking.id }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể giữ chỗ.");
      await reloadBookings();
    } finally {
      setBusy(false);
    }
  }

  async function savePassenger(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingBooking || !canCreateBooking || busy || !passengerInputsReady(editingBooking, isCustomerContactLocked(editingBooking))) return;
    const { id, source, customerName, customerPhone, customerEmail, transferAddress, transferPoint, parcelQuantity, parcelNote } = editingBooking;
    setBusy(true);
    setError("");
    try {
      const contact = isCustomerContactLocked(editingBooking) ? {} : { customerName, customerPhone, customerEmail };
      await bookingRequest("PATCH", { id, action: "edit-customer", source, ...contact, transferAddress, transferPoint, parcelQuantity, parcelNote });
      setEditingBooking(null);
      setAnnouncement(`Đã cập nhật thông tin vé ${id}.`);
      await reloadBookings();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể lưu thông tin hành khách.");
    } finally {
      setBusy(false);
    }
  }

  async function updateBooking(id: string, action: "cancel" | "record-payment" | "record-refund", details?: {
    cashAmount?: number; amount?: number; reference?: string;
  }) {
    if (!(action === "cancel" ? canCancelBooking : action === "record-refund" ? canRefund : canRecordPayment)) {
      setAnnouncement("Tài khoản chưa được cấp quyền thực hiện thao tác này.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await bookingRequest("PATCH", { id, action, ...(action !== "record-payment" && { source: selectedBooking?.source }), ...details });
      setAnnouncement(action === "cancel" ? `Đã hủy đặt chỗ ${id}.${selectedBooking?.paymentStatus === "Đã thanh toán" ? " Theo dõi yêu cầu tại mục Đang hoàn tiền." : ""}`
        : action === "record-refund" ? `Đã ghi nhận hoàn tiền cho vé ${id}.` : `Đã ghi nhận thanh toán cho vé ${id}.`);
      await reloadBookings();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể cập nhật vé.");
    } finally {
      setBusy(false);
    }
  }

  const selectedRoute = ticketRoutes.find((route) => route.id === (selectedTrip?.routeId ?? activeSearch.routeId));
  const transferFee = bookingDetails.transferAddress != null ? TRANSFER_FEE : 0;
  const estimate = selectedTrip && selectedSeats.length ? selectedTrip.price * selectedSeats.length + transferFee : 0;
  const unpaidCount = visibleBookings.filter((booking) => booking.status === "Đã giữ chỗ" && booking.paymentStatus === "Chưa thanh toán").length;
  const completedRefunds = visibleBookings.filter((booking) => booking.refundStatus === "refunded").length;
  const pendingRefunds = visibleBookings.filter((booking) => booking.refundStatus === "pending").length;

  return (
    <div className={styles.module}>
      {error ? <p role="alert">{error}</p> : <p role="status">{announcement}</p>}

      {view === "trips" && <>
      <form className={styles.searchPanel} onSubmit={submitSearch}>
        <label><span>Tuyến hành trình</span><select disabled={loading || !ticketRoutes.length} value={routeDraft || activeSearch.routeId} onChange={(event) => setRouteDraft(event.target.value)}>
          {!ticketRoutes.length && <option value="">{loading ? "Đang tải tuyến…" : error ? "Chưa tải được tuyến" : "Chưa có tuyến mở bán"}</option>}
          {ticketRoutes.map((route) => <option key={route.id} value={route.id}>{routeLabel(route)}</option>)}</select></label>
        <label><span>Ngày khởi hành</span><input required type="date" value={dateDraft || activeSearch.date} onChange={(event) => setDateDraft(event.target.value)} /></label>
        <button type="submit" disabled={loading || !ticketRoutes.length}>Tra cứu chuyến</button>
      </form>
        <section className={recordStyles.panel} aria-labelledby="trip-list-title">
          <div className={recordStyles.panelHeader}>
            <h2 id="trip-list-title">{selectedRoute ? routeLabel(selectedRoute) : "Danh sách chuyến"}</h2>
            <p>{formatTravelDate(activeSearch.date)} · {matchingTrips.length} chuyến</p>
          </div>
          {matchingTrips.length ? <div className={recordStyles.tableWrap}>
            <table className={recordStyles.table} aria-labelledby="trip-list-title">
              <thead><tr>{["Giờ chạy", "Dòng xe", "Chỗ trống", "Giá vé", "Thao tác"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{matchingTrips.map((trip) => <tr key={trip.id}>
                <td><strong>{trip.departure} → {trip.arrival}</strong><small>{trip.id}</small><small className={recordStyles.mobileInfo}>{trip.vehicle} · {formatDemoPrice(trip.price)} · {availableSeatCount(trip)} chỗ trống</small></td>
                <td>{trip.vehicle}<small>{trip.serviceClass}</small></td>
                <td>{availableSeatCount(trip)} {SEAT_LAYOUTS[seatLayout(trip.seatLayout)].noun}</td>
                <td>{formatDemoPrice(trip.price)}</td>
                <td><PortalPageLink href={`/ve-xe/chuyen/${encodeURIComponent(trip.id)}?${new URLSearchParams({ tuyen: trip.routeId, ngay: trip.date })}`}
                  label={`Chọn ghế chuyến ${trip.id}`}>Chọn ghế</PortalPageLink></td>
              </tr>)}</tbody>
            </table>
          </div> : <div className={recordStyles.empty}>{loading ? "Đang tải lịch chuyến…" : error ? <button type="button" onClick={reloadBookings}>Tải lại danh sách tuyến</button>
            : ticketRoutes.length ? "Chưa có chuyến cho ngày và tuyến đã chọn." : "Chưa có chuyến mở bán trong lịch của bạn."}</div>}
        </section>
      </>}

      {view === "trip" &&
        <section className={`${styles.seatPanel} ${recordStyles.panel} ${styles.tripDetail}`} id="dat-cho" aria-labelledby="seat-map-title">
          {selectedTrip ? (
            <>
              <div className={styles.panelHeading}>
                <div><span>{selectedTrip.id} · {formatTravelDate(selectedTrip.date)} · {selectedTrip.departure}</span><h2 id="seat-map-title">Sơ đồ {selectedNoun}</h2>{selectedRoute && <p>{routeLabel(selectedRoute)}</p>}</div>
                <strong>{selectedTrip.vehicle}</strong>
              </div>
              <div className={styles.legend} aria-label="Chú giải sơ đồ">
                <span><i data-state="available" />Còn trống</span><span><i data-state="selected" />Đang chọn</span>
                <span><i data-payment="paid" />Đã thanh toán</span><span><i data-payment="unpaid" />Chưa thanh toán</span>
                <span><span className={styles.seatTransfer} aria-hidden="true">TC</span>Trung chuyển</span>
              </div>
              <SeatDeckPicker key={selectedTrip.id} layout={selectedLayout} seats={seats}>{(rows, columns, deck) => (
              <div className={styles.coach} data-layout={selectedLayout}>
                <div className={styles.driver}><span aria-hidden="true">◉</span><small>Đầu xe</small></div>
                <div className={styles.seatMap} role="group" aria-label={deck ?? `Sơ đồ ${selectedNoun}`}>
                  {rows.map((row) => (
                    <div className={styles.seatRow} data-columns={columns} key={row[0].row}>
                      {row.map((seat) => {
                        const selected = selectedSeats.includes(seat.code);
                        const reservation = seat.reserved
                          ? bookingForSeat(mainBookings, selectedTrip.id, seat.code)
                          : null;
                        const payment = reservation ? (reservation.paymentStatus === "Đã thanh toán" ? "paid" : "unpaid") : undefined;
                        const hasTransfer = !!reservation?.transferAddress;
                        const stateLabel = reservation
                          ? `đã giữ bởi ${reservation.customerName}, ${reservation.paymentStatus.toLocaleLowerCase("vi")}`
                          : seat.reserved ? "đã giữ" : selected ? "đang chọn" : "còn trống";
                        const tooltipId = `seat-tip-${selectedTrip.id}-${seat.code}`;
                        return (
                          <div className={styles.seatCell} key={seat.code}>
                            <button
                              aria-describedby={seat.reserved ? tooltipId : undefined}
                              aria-haspopup={seat.reserved && !reservation ? "dialog" : undefined}
                              aria-label={`${selectedNoun} ${seat.code}: ${stateLabel}${hasTransfer ? ", có trung chuyển" : ""}`}
                              aria-pressed={seat.reserved ? undefined : selected}
                              className={styles.seat}
                              data-state={seat.reserved ? "reserved" : selected ? "selected" : "available"}
                              data-payment={payment}
                              onClick={() => {
                                if (reservation) router.push(bookingHref(reservation));
                                else if (seat.reserved) setSelectedHold({ code: seat.code, trip: selectedTrip });
                                else toggleSeat(seat.code);
                              }}
                              type="button"
                            >
                              {seat.code}
                              {hasTransfer ? <span className={styles.seatTransfer} aria-hidden="true">TC</span> : null}
                            </button>
                            {seat.reserved ? (
                              <div className={styles.seatTooltip} id={tooltipId} role="tooltip">
                                <span>{reservation ? "Khách đã đặt" : "Ghế đang giữ"}</span>
                                {reservation ? <>
                                  <strong>{reservation.customerName}</strong>
                                  <b>{reservation.customerPhone}</b>
                                  <small>{reservation.bookingChannel} · {paymentLabel(reservation)} · {paymentMethodLabel(reservation)}</small>
                                  {hasTransfer ? <small>Có trung chuyển</small> : null}
                                </> : <small>Chưa có vé hành khách liên kết.</small>}
                                <em>Bấm để xem đầy đủ</em>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
              )}</SeatDeckPicker>
              <div className={styles.tripFacts}><div><span>Điểm đón</span><strong>{selectedTrip.pickupPoint}</strong></div><div><span>Điểm trả</span><strong>{selectedTrip.dropoffPoint}</strong></div></div>
              <div className={styles.customerForm}>
                <div className={styles.customerFormHeading}>
                  <div><span>Thông tin hành khách</span><strong>Liên hệ & thanh toán</strong></div>
                  <small>* Bắt buộc</small>
                </div>
                <div className={styles.customerFields}>
                  <CustomerPhoneLookup scope="manager" value={bookingDetails.customerPhone}
                    onChange={(customerPhone) => {
                      setBookingDetails((current) => ({ ...current, customerPhone,
                        ...(counterProfileId ? { customerName: "", customerEmail: "" } : {}) }));
                      setCounterProfileId(undefined);
                    }}
                    onContact={(contact) => {
                      setCounterProfileId(contact?.id);
                      setCounterAddress(contact?.address ? { address: contact.address, point: contact.addressPoint ?? null } : null);
                      if (contact) setBookingDetails((current) => ({ ...current, customerPhone: contact.phone,
                        customerName: contact.name.slice(0, 100), customerEmail: contact.email }));
                    }} />
                  <label>
                    <span>Họ và tên *</span>
                    <input
                      autoComplete="name"
                      maxLength={100}
                      placeholder="Nhập tên hành khách"
                      required
                      readOnly={!!counterProfileId}
                      value={bookingDetails.customerName}
                      onChange={(event) => setBookingDetails((current) => ({ ...current, customerName: event.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Email liên hệ</span>
                    <input type="email" autoComplete="email" maxLength={254} value={bookingDetails.customerEmail ?? ""} readOnly={!!counterProfileId}
                      onChange={(event) => setBookingDetails((current) => ({ ...current, customerEmail: event.target.value }))} />
                  </label>
                  {counterProfileId && <p className={styles.wideField}><PortalPageLink href={`/khach-hang/${counterProfileId}`} label="Mở hồ sơ khách hàng">Mở hồ sơ khách hàng</PortalPageLink></p>}
                  <label>
                    <span>Hình thức đặt vé</span>
                    <select value={bookingDetails.bookingChannel} onChange={(event) => setBookingDetails((current) => ({ ...current, bookingChannel: event.target.value as BookingDetails["bookingChannel"] }))}>
                      {BOOKING_CHANNELS.filter((channel) => channel !== "Website").map((channel) => <option key={channel}>{channel}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Trạng thái thanh toán</span>
                    <select value={bookingDetails.paymentStatus} onChange={(event) => setBookingDetails((current) => ({ ...current, paymentStatus: event.target.value as BookingDetails["paymentStatus"] }))}>
                      {PAYMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Phương thức thanh toán</span>
                    <select value={bookingDetails.paymentMethod} onChange={(event) => setBookingDetails((current) => ({ ...current, paymentMethod: event.target.value as BookingDetails["paymentMethod"] }))}>
                      {PAYMENT_METHODS.map((method) => <option key={method}>{method}</option>)}
                    </select>
                  </label>
                  <PassengerServicesFields details={bookingDetails} savedAddress={counterAddress}
                    onChange={(changes) => setBookingDetails((current) => ({ ...current, ...changes }))} />
                </div>
              </div>
              <div className={styles.summary}>
                <div><span>Ghế đã chọn</span><strong>{selectedSeats.length ? [...selectedSeats].sort().join(", ") : "Chưa chọn"}</strong></div>
                <div><span>Tạm tính</span><strong>{formatDemoPrice(estimate)}</strong>
                  {transferFee > 0 && selectedSeats.length > 0 ? <small>Gồm {formatDemoPrice(transferFee)} phí trung chuyển</small> : null}</div>
                <button
                  disabled={selectedSeats.length === 0 || !contactReady || !canCreateBooking || busy}
                  title={!canCreateBooking
                    ? "Vai trò hiện tại không có quyền tạo đặt chỗ."
                    : !contactReady
                      ? "Kiểm tra thông tin hành khách và dịch vụ kèm theo."
                      : undefined}
                  onClick={confirmBooking}
                  type="button"
                >
                  Xác nhận giữ chỗ
                </button>
                <p>Thông tin liên hệ và thanh toán sẽ xuất hiện ngay trong danh sách khách đã đặt.</p>
              </div>
            </>
          ) : <p className={recordStyles.empty}>{loading ? "Đang tải sơ đồ chỗ…" : "Chuyến đã đóng bán hoặc không còn trên lịch."}</p>}
        </section>
      }

      {view === "bookings" && <section className={styles.history} aria-labelledby="booking-history-title">
        <div className={styles.historyHeading}>
          <div><h2 id="booking-history-title">Hành khách đã đặt vé</h2><p>{visibleBookings.length} đặt chỗ · {unpaidCount} chưa thanh toán</p></div>
          <div className={styles.historyControls}>
            <label>Ngày đi
              <input type="date" value={historyDay} onChange={(event) => {
                setHistoryDay(event.target.value);
                setPage(1);
                setLoading(true);
                setWorkspace(EMPTY_WORKSPACE);
              }} />
            </label>
            <label><span className="sr-only">Tìm hành khách</span><input placeholder={showLogistics ? "Tìm tên, SĐT, mã vé..." : "Tìm tên, mã vé, tuyến..."} type="search" value={bookingSearch} onChange={(event) => { setBookingSearch(event.target.value); setPage(1); }} /></label>
            <button type="button" aria-pressed={onlineOnly} onClick={() => { setOnlineOnly((active) => !active); setPage(1); }}>Đặt online ({onlineCount})</button>
            <button type="button" aria-pressed={refundFilter === "pending"} onClick={() => { setRefundFilter((active) => active === "pending" ? undefined : "pending"); setPage(1); }}>Đang hoàn tiền ({pendingRefunds})</button>
            <button type="button" aria-pressed={refundFilter === "refunded"} onClick={() => { setRefundFilter((active) => active === "refunded" ? undefined : "refunded"); setPage(1); }}>Đã hoàn tiền ({completedRefunds})</button>
            <button type="button" disabled={busy} onClick={reloadBookings}>Làm mới</button>
          </div>
        </div>
        {workspace.onlineBookingsUnavailable ? <p className={styles.historyNotice} role="status">Chưa tải được vé VNPay. Bạn có thể bấm Làm mới để thử lại.</p> : null}
        {pages > 1 && <nav className={styles.historyControls} aria-label="Phân trang vé">
          <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trang trước</button>
          <span aria-live="polite">{filteredBookings.length} vé · Trang {currentPage}/{pages}</span>
          <button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Trang sau</button>
        </nav>}
        {filteredBookings.length > 0 ? <div className={recordStyles.tableWrap}>
          <table className={recordStyles.table} aria-labelledby="booking-history-title">
            <thead><tr>{["Vé và hành khách", "Hành trình", "Thanh toán", "Thao tác"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{pageItems.map((booking) => <tr key={`${booking.source ?? "main"}:${booking.id}`}>
              <td><strong>{booking.customerName}</strong><small>{booking.id} · {bookingChannelLabel(booking)}</small>{booking.status === "Đã hủy" && <small>{booking.holdExpired ? "Hết hạn giữ chỗ" : "Đã hủy"}</small>}<small className={recordStyles.mobileInfo}>{paymentLabel(booking)} · {formatDemoPrice(booking.total)}</small></td>
              <td>{booking.routeLabel}<small>{formatTravelDate(booking.date)} · {booking.departure} · {booking.seats.join(", ")}</small></td>
              <td><strong>{formatDemoPrice(booking.total)}</strong><small>{paymentLabel(booking)} · {paymentMethodLabel(booking)}</small></td>
              <td><PortalPageLink href={bookingHref(booking)} label={`Xem thêm vé ${booking.id}`}>Xem thêm</PortalPageLink></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className={recordStyles.empty}>{loading ? "Đang tải danh sách vé…" : "Không tìm thấy vé phù hợp."}</p>}
      </section>}

      {view === "booking" && (selectedBooking ? (
          <section className={`${recordStyles.panel} ${styles.bookingDialogCard}`} aria-labelledby="booking-detail-title">
            <div className={styles.bookingDialogHeading}>
              <div>
                <span>CHI TIẾT GHẾ ĐÃ ĐẶT</span>
                <h2 id="booking-detail-title">{selectedBooking.customerName}</h2>
                <p>{selectedBooking.id}</p>
              </div>
            </div>
            <dl className={styles.bookingDetailGrid}>
              {selectedBooking.customerPhone && <div><dt>{can("customer:read") ? "Số điện thoại khi đặt" : "Điện thoại liên hệ"}</dt><dd>{selectedBooking.customerPhone}</dd></div>}
              {selectedBooking.customerContact && <>
                <div><dt>Tên trong hồ sơ hiện tại</dt><dd>{selectedBooking.customerContact.name}</dd></div>
                <div><dt>Điện thoại hiện tại</dt><dd>{selectedBooking.customerContact.phone || "Chưa cập nhật"}</dd></div>
              </>}
              {(selectedBooking.customerContact?.email || selectedBooking.customerEmail) ? <div><dt>Email liên hệ</dt><dd>{selectedBooking.customerContact?.email || selectedBooking.customerEmail}</dd></div> : null}
              <div><dt>Ghế</dt><dd>{selectedBooking.seats.join(", ")}</dd></div>
              <div><dt>Trạng thái đặt chỗ</dt><dd>{selectedBooking.holdExpired ? "Hết hạn giữ chỗ" : selectedBooking.status}</dd></div>
              <div className={styles.bookingDetailWide}><dt>Hành trình</dt><dd>{selectedBooking.routeLabel}</dd></div>
              <div><dt>Khởi hành</dt><dd>{formatTravelDate(selectedBooking.date)} · {selectedBooking.departure}</dd></div>
              <div><dt>Hình thức đặt</dt><dd>{bookingChannelLabel(selectedBooking)}</dd></div>
              {selectedBooking.holdExpiresAt && selectedBooking.status === "Đã giữ chỗ" && selectedBooking.paymentStatus === "Chưa thanh toán" &&
                <div><dt>Giữ chỗ đến</dt><dd>{new Date(selectedBooking.holdExpiresAt).toLocaleString("vi-VN", { timeZone: OPERATING_TIME_ZONE, dateStyle: "short", timeStyle: "short" })}</dd></div>}
              <div><dt>Thanh toán</dt><dd>{paymentLabel(selectedBooking)}</dd></div>
              <div><dt>Phương thức</dt><dd>{paymentMethodLabel(selectedBooking)}</dd></div>
              <div><dt>Tổng tiền</dt><dd>{formatDemoPrice(selectedBooking.total)}</dd></div>
              {cashOrder ? <div className={styles.bookingDetailWide}><dt>Còn phải thu cho đơn {cashOrder}</dt><dd>{formatDemoPrice(cashDue ?? 0)}</dd></div> : null}
              <div><dt>Thời điểm tạo</dt><dd>{selectedBooking.createdAt}</dd></div>
              {!showLogistics ? <div><dt>Phí trung chuyển</dt><dd>{formatDemoPrice(selectedBooking.transferFee ?? 0)}</dd></div> : <>
              {selectedBooking.transferAddress ? <div className={styles.bookingDetailWide}><dt>Địa chỉ trung chuyển · {formatDemoPrice(selectedBooking.transferFee ?? 0)}</dt><dd>
                {selectedBooking.transferPoint ? <a href={mapPointHref(selectedBooking.transferPoint)} target="_blank" rel="noreferrer">{selectedBooking.transferAddress}</a>
                  : selectedBooking.transferAddress}
              </dd></div> : <div><dt>Trung chuyển</dt><dd>Không đăng ký</dd></div>}
              <div><dt>Số lượng đồ gửi</dt><dd>{selectedBooking.parcelQuantity ?? 0}</dd></div>
              {selectedBooking.parcelNote ? <div className={styles.bookingDetailWide}><dt>Ghi chú đồ gửi</dt><dd>{selectedBooking.parcelNote}</dd></div> : null}
              </>}
              {selectedBooking.providerTransaction ? <div><dt>Mã giao dịch thanh toán</dt><dd>{selectedBooking.providerTransaction}</dd></div> : null}
              {selectedBooking.refundAmount !== undefined ? <div><dt>Số tiền đã hoàn</dt><dd>{formatDemoPrice(selectedBooking.refundAmount)}</dd></div> : null}
              {selectedBooking.refundedAt && <div><dt>Thời điểm ghi nhận hoàn tiền</dt><dd>{new Date(selectedBooking.refundedAt).toLocaleString("vi-VN", { timeZone: OPERATING_TIME_ZONE })}</dd></div>}
              {selectedBooking.refundReference ? <div><dt>Mã hoàn tiền</dt><dd>{selectedBooking.refundReference}</dd></div> : null}
            </dl>
            {editingBooking ? <form className={styles.bookingEditForm} onSubmit={savePassenger}>
              <strong>{isCustomerContactLocked(editingBooking) ? "Sửa trung chuyển và đồ gửi" : "Sửa thông tin khách và đồ gửi"}</strong>
              <div className={styles.customerFields}>
                {!isCustomerContactLocked(editingBooking) && <>
                <label><span>Họ và tên *</span><input required minLength={2} maxLength={100} autoComplete="name"
                  value={editingBooking.customerName} onChange={(event) => setEditingBooking({ ...editingBooking, customerName: event.target.value })} /></label>
                <label><span>Số điện thoại *</span><input type="tel" required maxLength={32} pattern={PHONE_PATTERN} autoComplete="tel"
                  value={editingBooking.customerPhone} onChange={(event) => setEditingBooking({ ...editingBooking, customerPhone: event.target.value })} /></label>
                <label className={styles.wideField}><span>Email liên hệ</span><input type="email" maxLength={254} autoComplete="email"
                  value={editingBooking.customerEmail ?? ""} onChange={(event) => setEditingBooking({ ...editingBooking, customerEmail: event.target.value })} /></label>
                </>}
                <PassengerServicesFields details={editingBooking} editing
                  onChange={(changes) => setEditingBooking({ ...editingBooking, ...changes })} />
              </div>
              <div className={styles.bookingDialogActions}>
                <button type="button" disabled={busy} onClick={() => { setError(""); setEditingBooking(null); }}>Bỏ thay đổi</button>
                <button type="submit" disabled={busy || !passengerInputsReady(editingBooking, isCustomerContactLocked(editingBooking))}>Lưu thông tin</button>
              </div>
            </form> : null}
            {selectedBooking.refundStatus && <section className={styles.refundForm}>
              <strong>{selectedBooking.refundStatus === "pending" ? "Đang hoàn tiền · Chờ đối soát" : "Đã ghi nhận hoàn tiền"}</strong>
              {selectedBooking.refundStatus === "pending" && <p>Ghế đã được giải phóng. Đối chiếu khoản thu {formatDemoPrice(selectedBooking.total)} và liên hệ khách để thống nhất số tiền hoàn.</p>}
              {selectedBooking.source === "vnpay" ? <p>VNPay Sandbox chỉ ghi nhận trạng thái hoàn tiền, không chuyển tiền thật.</p>
                : selectedBooking.refundStatus === "pending" && selectedBooking.paymentMethod === "Tiền mặt" && <p>Mở ca tại <PortalPageLink href="/quan-tri/so-quy">Sổ quỹ</PortalPageLink> trước khi xác nhận chi tiền mặt.</p>}
            </section>}
            {selectedBooking.status === "Đã hủy" && selectedBooking.paymentStatus === "Chưa thanh toán" && <p>Vé chưa thanh toán nên không phát sinh hoàn tiền.</p>}
            {!editingBooking && selectedBooking.refundStatus === "pending" && canRefund ? <form className={styles.refundForm} onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              void updateBooking(selectedBooking.id, "record-refund", { amount: Number(fields.get("amount")), reference: String(fields.get("reference")) });
            }}>
              <p>{selectedBooking.source === "vnpay" ? "Nhập số tiền và mã đối soát của lần hoàn trên Sandbox." : "Chỉ xác nhận sau khi đã hoàn tiền. Nhập số tiền thực trả và mã giao dịch hoặc số chứng từ tại quầy."}</p>
              <label>Số tiền đã hoàn (₫)<input name="amount" type="number" min={1} defaultValue={selectedBooking.total} max={selectedBooking.total} step={1} required /></label>
              <label>Mã giao dịch hoặc số chứng từ<input name="reference" minLength={2} maxLength={100} required /></label>
              <button disabled={busy} type="submit">Xác nhận đã hoàn tiền</button>
            </form> : null}
            <div className={styles.bookingDialogActions}>
              {phoneLink(selectedBooking.customerContact?.phone || selectedBooking.customerPhone) ? <a href={phoneLink(selectedBooking.customerContact?.phone || selectedBooking.customerPhone)}>Gọi khách hàng</a> : null}
              {can("customer:read") && selectedBooking.customerProfileId && <PortalPageLink href={`/khach-hang/${selectedBooking.customerProfileId}`} label="Mở hồ sơ khách hàng">Mở hồ sơ khách hàng</PortalPageLink>}
              {!editingBooking && canCreateBooking && selectedBooking.status === "Đã giữ chỗ"
                ? <button disabled={busy} type="button" onClick={() => { setError(""); setEditingBooking(selectedBooking); }}>Sửa thông tin</button> : null}
              {!editingBooking && canRecordPayment && selectedBooking.source !== "vnpay" && selectedBooking.status === "Đã giữ chỗ" && selectedBooking.paymentStatus === "Chưa thanh toán"
                && selectedBooking.onlineStatus !== "pending" && selectedBooking.onlineStatus !== "review"
                ? <button disabled={!canRecordPayment || busy} onClick={() => updateBooking(selectedBooking.id, "record-payment", { cashAmount: cashDue })} type="button">{cashOrder ? "Xác nhận đã thu tiền mặt cả đơn" : "Ghi nhận đã thanh toán"}</button>
                : null}
              {!editingBooking && canCancelBooking && selectedBooking.status === "Đã giữ chỗ"
                && (selectedBooking.onlineStatus === "pending" || selectedBooking.onlineStatus === "review")
                && <p>Chờ đối soát giao dịch trước khi hủy vé này.</p>}
              {!editingBooking && canCancelBooking && selectedBooking.status === "Đã giữ chỗ"
                && selectedBooking.onlineStatus !== "pending" && selectedBooking.onlineStatus !== "review"
                ? <button disabled={busy} onClick={() => {
                  if (window.confirm(`Hủy vé ${selectedBooking.id} và giải phóng ghế ${selectedBooking.seats.join(", ")}? ${selectedBooking.paymentStatus === "Đã thanh toán" ? "Vé sẽ chuyển sang Đang hoàn tiền để đối soát." : "Vé chưa thanh toán, không cần hoàn tiền."}`)) void updateBooking(selectedBooking.id, "cancel");
                }} type="button">Hủy vé</button> : null}
            </div>
          </section>
      ) : <p className={recordStyles.empty}>{loading ? "Đang tải chi tiết vé…" : source === "vnpay" && workspace.onlineBookingsUnavailable ? "Chưa tải được vé VNPay. Vui lòng thử lại." : "Không tìm thấy vé."}</p>)}

      {view === "trip" && <dialog
        aria-labelledby="booking-detail-title"
        className={styles.bookingDialog}
        onCancel={() => setSelectedHold(null)}
        ref={bookingDialogRef}
      >
        {selectedHold ? (
          <div className={styles.bookingDialogCard}>
            <div className={styles.bookingDialogHeading}>
              <div><h2 id="booking-detail-title">Ghế {selectedHold.code}</h2><p>{selectedHold.trip.id}</p></div>
              <button aria-label="Đóng thông tin ghế" onClick={() => setSelectedHold(null)} type="button">×</button>
            </div>
            <dl className={styles.bookingDetailGrid}>
              <div><dt>Trạng thái</dt><dd>Đang giữ chỗ</dd></div>
              <div><dt>Khởi hành</dt><dd>{formatTravelDate(selectedHold.trip.date)} · {selectedHold.trip.departure}</dd></div>
              <div className={styles.bookingDetailWide}><dt>Hành trình</dt><dd>{selectedRoute ? routeLabel(selectedRoute) : selectedHold.trip.routeId}</dd></div>
              <div><dt>Điểm đón</dt><dd>{selectedHold.trip.pickupPoint}</dd></div>
              <div><dt>Điểm trả</dt><dd>{selectedHold.trip.dropoffPoint}</dd></div>
            </dl>
            <p>Ghế này chưa có vé hành khách liên kết.</p>
            <div className={styles.bookingDialogActions}><button onClick={() => setSelectedHold(null)} type="button">Đóng</button></div>
          </div>
        ) : null}
      </dialog>}
    </div>
  );
}
