"use client";

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { PARCEL_NOTE_MAX, PARCEL_QUANTITY_MAX, TRANSFER_ADDRESS_MAX, TRANSFER_ADDRESS_MIN, TRANSFER_FEE } from "../../../lib/passenger-services";
import { normalizeBookingPhone } from "../../../lib/customer-orders";
import { useDemoAccess } from "../../_components/access/DemoAccessProvider";
import { SEAT_LAYOUTS, seatLayout } from "../_lib/seat-layout";
import SeatDeckPicker from "./SeatDeckPicker";
import {
  availableSeatCount,
  bookingForSeat,
  BOOKING_CHANNELS,
  DEFAULT_TRAVEL_DATE,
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

async function bookingRequest(method = "GET", data?: unknown) {
  const response = await fetch("/api/manager/bookings", {
    method,
    cache: "no-store",
    ...(data ? { headers: { "content-type": "application/json" }, body: JSON.stringify(data) } : {}),
  });
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail ?? "Không thể tải dữ liệu bán vé.");
  return result;
}

function contactHref(phone: string) {
  const normalized = phone.replace(/[^\d+]/g, "");
  return normalized.replace(/\D/g, "").length >= 7 ? `tel:${normalized}` : undefined;
}

function paymentLabel(booking: DemoBooking) {
  if (booking.refundStatus === "pending") return "Đang hoàn tiền";
  if (booking.refundStatus === "refunded") return "Vé đã hoàn tiền";
  if (booking.status === "Đã hủy" || booking.paymentStatus === "Đã thanh toán") return booking.paymentStatus;
  if (booking.onlineStatus === "review") return "Đang đối soát";
  if (booking.onlineStatus === "pending") return "Đang xử lý";
  if (booking.onlineStatus === "failed") return "Thanh toán chưa thành công";
  return booking.paymentStatus;
}

function paymentMethodLabel(booking: DemoBooking) {
  const method = booking.paymentProvider ?? (booking.source === "vnpay" && booking.paymentMethod === "Ví điện tử"
    ? "VNPay" : booking.paymentMethod);
  return booking.source === "vnpay" ? `${method} (Sandbox)` : method;
}

function PassengerServicesFields({ details, onChange, editing = false }: {
  details: Pick<BookingDetails, "transferAddress" | "parcelQuantity" | "parcelNote">;
  onChange: (changes: Pick<BookingDetails, "transferAddress" | "parcelQuantity" | "parcelNote">) => void;
  editing?: boolean;
}) {
  const hasTransfer = details.transferAddress != null;
  return <>
    {editing ? null : <label>
      <span>Trung chuyển</span>
      <select value={hasTransfer ? "yes" : "no"} onChange={(event) => onChange({ transferAddress: event.target.value === "yes" ? "" : null })}>
        <option value="no">Không trung chuyển</option>
        <option value="yes">Có trung chuyển (+{formatDemoPrice(TRANSFER_FEE)})</option>
      </select>
    </label>}
    {hasTransfer ? <label className={styles.wideField}>
      <span>Địa chỉ trung chuyển *</span>
      <input required minLength={TRANSFER_ADDRESS_MIN} maxLength={TRANSFER_ADDRESS_MAX} value={details.transferAddress ?? ""}
        onChange={(event) => onChange({ transferAddress: event.target.value })} />
    </label> : null}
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

function passengerInputsReady(details: Pick<BookingDetails, "customerName" | "customerPhone" | "transferAddress" | "parcelQuantity">) {
  const quantity = details.parcelQuantity ?? 0;
  return details.customerName.trim().length >= 2
    && /^[+0-9 ().-]+$/u.test(details.customerPhone)
    && /^[0-9]{7,15}$/u.test(normalizeBookingPhone(details.customerPhone))
    && (details.transferAddress == null || details.transferAddress.trim().length >= TRANSFER_ADDRESS_MIN)
    && Number.isInteger(quantity) && quantity >= 0 && quantity <= PARCEL_QUANTITY_MAX;
}

export default function TicketBookingClient() {
  const { can } = useDemoAccess();
  const canCreateBooking = can("booking:create");
  const canCancelBooking = can("booking:cancel");
  const canRecordPayment = can("invoice:record-payment");
  const [workspace, setWorkspace] = useState(EMPTY_WORKSPACE);
  const { bookings: visibleBookings, routes: ticketRoutes, trips: ticketTrips } = workspace;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [routeDraft, setRouteDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");
  const [search, setSearch] = useState<{ routeId: string; date: string } | null>(null);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [bookingDetails, setBookingDetails] = useState<BookingDetails>(INITIAL_BOOKING_DETAILS);
  const [bookingSearch, setBookingSearch] = useState("");
  const [pendingRefundsOnly, setPendingRefundsOnly] = useState(false);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<DemoBooking | null>(null);
  const [selectedHold, setSelectedHold] = useState<HeldSeat | null>(null);
  const [editingBooking, setEditingBooking] = useState<DemoBooking | null>(null);
  const cashOrder = selectedBooking?.source !== "vnpay" && selectedBooking?.paymentMethod === "Tiền mặt" ? selectedBooking.customerOrderId : undefined;
  const cashDue = cashOrder ? visibleBookings
    .filter((booking) => booking.customerOrderId === cashOrder && booking.status === "Đã giữ chỗ" && booking.paymentStatus === "Chưa thanh toán")
    .reduce((total, booking) => total + booking.total, 0) : undefined;
  const [announcement, setAnnouncement] = useState("");
  const bookingDialogRef = useRef<HTMLDialogElement>(null);
  const defaultRoute = ticketTrips[0]?.routeId ?? ticketRoutes[0]?.id ?? "";
  const activeSearch = search ?? { routeId: defaultRoute, date: ticketTrips[0]?.date ?? DEFAULT_TRAVEL_DATE };
  const matchingTrips = ticketTrips.filter((trip) => trip.routeId === activeSearch.routeId && trip.date === activeSearch.date);
  const selectedTrip = matchingTrips.find((trip) => trip.id === selectedTripId) ?? matchingTrips[0] ?? null;
  const selectedLayout = seatLayout(selectedTrip?.seatLayout);
  const selectedNoun = SEAT_LAYOUTS[selectedLayout].noun;
  const seats = selectedTrip ? seatsFor(selectedTrip) : [];
  const mainBookings = useMemo(() => visibleBookings.filter(({ source }) => source !== "vnpay"), [visibleBookings]);
  const contactReady = passengerInputsReady(bookingDetails);
  const onlineCount = visibleBookings.filter((booking) => booking.bookingChannel === "Website").length;
  const filteredBookings = useMemo(() => {
    const keyword = bookingSearch.trim().toLocaleLowerCase("vi");
    return visibleBookings.filter((booking) => (!pendingRefundsOnly || booking.refundStatus === "pending")
      && (!onlineOnly || booking.bookingChannel === "Website")
      && (!keyword || [
        booking.id, booking.customerName, booking.customerPhone, booking.routeLabel,
        booking.bookingChannel, booking.customerOrderId ?? "", booking.customerEmail ?? "", paymentMethodLabel(booking),
      ].some((value) => value.toLocaleLowerCase("vi").includes(keyword))));
  }, [bookingSearch, onlineOnly, pendingRefundsOnly, visibleBookings]);

  useEffect(() => {
    let active = true;
    void bookingRequest().then((result: BookingWorkspace) => {
      if (active) setWorkspace(result);
    }).catch(() => { if (active) setError("Không thể tải dữ liệu bán vé."); });
    return () => { active = false; };
  }, []);

  async function reloadBookings() {
    try {
      setWorkspace(await bookingRequest());
    } catch {
      setError("Không thể cập nhật danh sách vé. Hãy thử làm mới.");
    }
  }

  useEffect(() => {
    const dialog = bookingDialogRef.current;
    if (!dialog) return;
    if ((selectedBooking || selectedHold) && !dialog.open) dialog.showModal();
    if (!selectedBooking && !selectedHold && dialog.open) dialog.close();
  }, [selectedBooking, selectedHold]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const routeId = routeDraft || activeSearch.routeId;
    const date = dateDraft || activeSearch.date;
    const results = ticketTrips.filter((trip) => trip.routeId === routeId && trip.date === date);
    setSearch({ routeId, date });
    setSelectedTripId(results[0]?.id ?? "");
    setSelectedSeats([]);
    setAnnouncement(results.length > 0 ? `Đã tìm thấy ${results.length} chuyến phù hợp.` : "Không có chuyến phù hợp.");
  }

  function selectTrip(trip: TicketTrip) {
    setSelectedTripId(trip.id);
    setSelectedSeats([]);
    setAnnouncement(`Đã chọn chuyến ${trip.id}, khởi hành lúc ${trip.departure}.`);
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
      setAnnouncement(`Đã tạo vé ${booking.id}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể giữ chỗ.");
    } finally {
      await reloadBookings();
      setBusy(false);
    }
  }

  function openBooking(booking: DemoBooking) {
    setError("");
    setEditingBooking(null);
    setSelectedHold(null);
    setSelectedBooking(booking);
  }

  function openSeatHold(hold: HeldSeat) {
    setSelectedBooking(null);
    setEditingBooking(null);
    setSelectedHold(hold);
  }

  function closeDetails() {
    setSelectedBooking(null);
    setEditingBooking(null);
    setSelectedHold(null);
  }

  async function savePassenger(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingBooking || !canCreateBooking || busy || !passengerInputsReady(editingBooking)) return;
    const { id, source, customerName, customerPhone, customerEmail, transferAddress, parcelQuantity, parcelNote } = editingBooking;
    setBusy(true);
    setError("");
    try {
      await bookingRequest("PATCH", { id, action: "edit-customer", source, customerName, customerPhone, customerEmail, transferAddress, parcelQuantity, parcelNote });
      setEditingBooking(null);
      setSelectedBooking(null);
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
    if (!(action === "cancel" ? canCancelBooking : canRecordPayment)) {
      setAnnouncement("Tài khoản chưa được cấp quyền thực hiện thao tác này.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await bookingRequest("PATCH", { id, action, ...details });
      setSelectedBooking(null);
      setAnnouncement(action === "cancel" ? `Đã hủy đặt chỗ ${id}.`
        : action === "record-refund" ? `Đã ghi nhận hoàn tiền cho vé ${id}.` : `Đã ghi nhận thanh toán cho vé ${id}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể cập nhật vé.");
    } finally {
      await reloadBookings();
      setBusy(false);
    }
  }

  const selectedRoute = ticketRoutes.find((route) => route.id === activeSearch.routeId);
  const transferFee = bookingDetails.transferAddress != null ? TRANSFER_FEE : 0;
  const estimate = selectedTrip && selectedSeats.length ? selectedTrip.price * selectedSeats.length + transferFee : 0;
  const unpaidCount = visibleBookings.filter((booking) => booking.status === "Đã giữ chỗ" && booking.paymentStatus === "Chưa thanh toán").length;
  const pendingRefunds = visibleBookings.filter((booking) => booking.refundStatus === "pending").length;

  return (
    <div className={styles.module}>
      {error ? <p role="alert">{error}</p> : <p role="status">{announcement}</p>}

      <section className={styles.hero} aria-labelledby="ticket-search-title">
        <div>
          <span className={styles.kicker}>QUẦY VÉ TRONG CA</span>
          <h2 id="ticket-search-title">Tìm chuyến, chọn ghế, xuất vé</h2>
          <p>Mọi thao tác bán vé được gom trong một quy trình duy nhất.</p>
        </div>
        <div className={styles.heroMetrics} aria-label="Tổng quan vé">
          <div><strong>{ticketTrips.length}</strong><span>chuyến đang mở bán</span></div>
          <div><strong>{ticketRoutes.length}</strong><span>tuyến khai thác</span></div>
          <div><strong>{visibleBookings.filter((booking) => booking.status === "Đã giữ chỗ").length}</strong><span>giao dịch trong ca</span></div>
        </div>
      </section>

      <form className={styles.searchPanel} onSubmit={submitSearch}>
        <label><span>Tuyến hành trình</span><select value={routeDraft || defaultRoute} onChange={(event) => setRouteDraft(event.target.value)}>{ticketRoutes.map((route) => <option key={route.id} value={route.id}>{routeLabel(route)}</option>)}</select></label>
        <label><span>Ngày khởi hành</span><input required type="date" value={dateDraft || activeSearch.date} onChange={(event) => setDateDraft(event.target.value)} /></label>
        <button type="submit">Tra cứu chuyến</button>
      </form>

      <div className={styles.bookingGrid}>
        <section className={styles.tripPanel} aria-labelledby="trip-list-title">
          <div className={styles.panelHeading}>
            <div><span>Kết quả tra cứu</span><h2 id="trip-list-title">{selectedRoute ? routeLabel(selectedRoute) : "Chưa có tuyến"}</h2></div>
            <strong>{formatTravelDate(activeSearch.date)} · {matchingTrips.length} chuyến</strong>
          </div>
          <div className={styles.tripList}>
            {matchingTrips.map((trip) => (
              <button className={selectedTrip?.id === trip.id ? styles.tripActive : styles.trip} aria-pressed={selectedTrip?.id === trip.id} key={trip.id} onClick={() => selectTrip(trip)} type="button">
                <span className={styles.tripTime}><strong>{trip.departure}</strong><small>{trip.arrival}</small></span>
                <span className={styles.tripRoute}><strong>{trip.vehicle}</strong><small>{trip.serviceClass} · {selectedRoute?.duration}</small></span>
                <span className={styles.tripAvailability}><strong>{availableSeatCount(trip)} {SEAT_LAYOUTS[seatLayout(trip.seatLayout)].noun}</strong><small>{formatDemoPrice(trip.price)}</small></span>
              </button>
            ))}
            {matchingTrips.length === 0 ? <div className={styles.empty}><strong>Chưa có chuyến cho lựa chọn này</strong><p>Hãy thử ngày khác hoặc một tuyến khai thác khác.</p></div> : null}
          </div>
        </section>

        <section className={styles.seatPanel} id="dat-cho" aria-labelledby="seat-map-title">
          {selectedTrip ? (
            <>
              <div className={styles.panelHeading}>
                <div><span>{selectedTrip.id}</span><h2 id="seat-map-title">Sơ đồ {selectedNoun}</h2></div>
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
                              aria-haspopup={seat.reserved ? "dialog" : undefined}
                              aria-label={`${selectedNoun} ${seat.code}: ${stateLabel}${hasTransfer ? ", có trung chuyển" : ""}`}
                              aria-pressed={seat.reserved ? undefined : selected}
                              className={styles.seat}
                              data-state={seat.reserved ? "reserved" : selected ? "selected" : "available"}
                              data-payment={payment}
                              onClick={() => {
                                if (reservation) openBooking(reservation);
                                else if (seat.reserved) openSeatHold({ code: seat.code, trip: selectedTrip });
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
                  <label>
                    <span>Họ và tên *</span>
                    <input
                      autoComplete="name"
                      maxLength={100}
                      placeholder="Nhập tên hành khách"
                      required
                      value={bookingDetails.customerName}
                      onChange={(event) => setBookingDetails((current) => ({ ...current, customerName: event.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Số điện thoại *</span>
                    <input
                      autoComplete="tel"
                      inputMode="tel"
                      maxLength={32}
                      placeholder="Nhập số để liên hệ"
                      required
                      type="tel"
                      value={bookingDetails.customerPhone}
                      onChange={(event) => setBookingDetails((current) => ({ ...current, customerPhone: event.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Email liên hệ</span>
                    <input type="email" autoComplete="email" maxLength={320} value={bookingDetails.customerEmail ?? ""}
                      onChange={(event) => setBookingDetails((current) => ({ ...current, customerEmail: event.target.value }))} />
                  </label>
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
                  <PassengerServicesFields details={bookingDetails} onChange={(changes) => setBookingDetails((current) => ({ ...current, ...changes }))} />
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
          ) : <div className={styles.seatEmpty}><span aria-hidden="true">VX</span><strong>Chọn một chuyến</strong><p>Sơ đồ chỗ sẽ xuất hiện sau khi có kết quả phù hợp.</p></div>}
        </section>
      </div>

      <section className={styles.history} aria-labelledby="booking-history-title">
        <div className={styles.historyHeading}>
          <div><span>DANH SÁCH KHÁCH</span><h2 id="booking-history-title">Hành khách đã đặt vé</h2><p>{visibleBookings.length} đặt chỗ · {unpaidCount} chưa thanh toán</p></div>
          <div className={styles.historyControls}>
            <label><span className="sr-only">Tìm hành khách</span><input placeholder="Tìm tên, SĐT, mã vé..." type="search" value={bookingSearch} onChange={(event) => setBookingSearch(event.target.value)} /></label>
            <button type="button" aria-pressed={onlineOnly} onClick={() => setOnlineOnly((active) => !active)}>Đặt online ({onlineCount})</button>
            <button type="button" aria-pressed={pendingRefundsOnly} onClick={() => setPendingRefundsOnly((active) => !active)}>Đang hoàn tiền ({pendingRefunds})</button>
            <button type="button" disabled={busy} onClick={reloadBookings}>Làm mới</button>
          </div>
        </div>
        {workspace.onlineBookingsUnavailable ? <p className={styles.historyNotice} role="status">Chưa tải được vé VNPay. Bạn có thể bấm Làm mới để thử lại.</p> : null}
        {filteredBookings.length > 0 ? (
          <div className={styles.historyList}>
            {filteredBookings.map((booking) => {
              const phoneLink = contactHref(booking.customerPhone);
              return (
                <article key={`${booking.source ?? "main"}:${booking.id}`}>
                  <div className={styles.customerIdentity}>
                    <span>{booking.id}</span>
                    <strong>{booking.customerName}</strong>
                    {phoneLink ? <a href={phoneLink}>{booking.customerPhone}</a> : <small>{booking.customerPhone}</small>}
                  </div>
                  <div className={styles.bookingJourney}>
                    <strong>{booking.routeLabel}</strong>
                    <small>{formatTravelDate(booking.date)} · {booking.departure} · Ghế {booking.seats.join(", ")}</small>
                    <span>{booking.bookingChannel === "Website" ? "Đặt online" : booking.bookingChannel}{booking.customerOrderId ? ` · ${booking.customerOrderId}` : ""}</span>
                    {booking.transferAddress ? <small>Trung chuyển · {booking.transferAddress}</small> : null}
                    {booking.parcelQuantity ? <small>{booking.parcelQuantity} món đồ gửi</small> : null}
                  </div>
                  <div className={styles.paymentInfo}>
                    <strong>{formatDemoPrice(booking.total)}</strong>
                    <span data-payment={booking.paymentStatus}>{paymentLabel(booking)}</span>
                    <small>{paymentMethodLabel(booking)}</small>
                  </div>
                  <div className={styles.bookingActions}>
                    <button onClick={() => openBooking(booking)} type="button">Chi tiết</button>
                    {booking.status === "Đã giữ chỗ" && booking.source !== "vnpay" ? <button disabled={!canCancelBooking || busy} onClick={() => updateBooking(booking.id, "cancel")} type="button">Hủy vé</button> : <span data-status={booking.status}>{booking.status}</span>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : <div className={styles.historyEmpty}><strong>Không tìm thấy hành khách</strong><p>Thử tìm bằng tên, số điện thoại hoặc mã đặt chỗ khác.</p></div>}
      </section>

      <dialog
        aria-labelledby="booking-detail-title"
        className={styles.bookingDialog}
        onCancel={closeDetails}
        ref={bookingDialogRef}
      >
        {selectedBooking ? (
          <div className={styles.bookingDialogCard}>
            <div className={styles.bookingDialogHeading}>
              <div>
                <span>CHI TIẾT GHẾ ĐÃ ĐẶT</span>
                <h2 id="booking-detail-title">{selectedBooking.customerName}</h2>
                <p>{selectedBooking.id}</p>
              </div>
              <button aria-label="Đóng thông tin đặt vé" onClick={closeDetails} type="button">×</button>
            </div>
            <dl className={styles.bookingDetailGrid}>
              <div><dt>Số điện thoại</dt><dd>{selectedBooking.customerPhone}</dd></div>
              {selectedBooking.customerEmail ? <div><dt>Email liên hệ</dt><dd>{selectedBooking.customerEmail}</dd></div> : null}
              <div><dt>Ghế</dt><dd>{selectedBooking.seats.join(", ")}</dd></div>
              <div className={styles.bookingDetailWide}><dt>Hành trình</dt><dd>{selectedBooking.routeLabel}</dd></div>
              <div><dt>Khởi hành</dt><dd>{formatTravelDate(selectedBooking.date)} · {selectedBooking.departure}</dd></div>
              <div><dt>Hình thức đặt</dt><dd>{selectedBooking.bookingChannel === "Website" ? "Đặt online" : selectedBooking.bookingChannel}</dd></div>
              <div><dt>Thanh toán</dt><dd>{paymentLabel(selectedBooking)}</dd></div>
              <div><dt>Phương thức</dt><dd>{paymentMethodLabel(selectedBooking)}</dd></div>
              <div><dt>Tổng tiền</dt><dd>{formatDemoPrice(selectedBooking.total)}</dd></div>
              {cashOrder ? <div className={styles.bookingDetailWide}><dt>Còn phải thu cho đơn {cashOrder}</dt><dd>{formatDemoPrice(cashDue ?? 0)}</dd></div> : null}
              <div><dt>Thời điểm tạo</dt><dd>{selectedBooking.createdAt}</dd></div>
              {selectedBooking.transferAddress ? <div className={styles.bookingDetailWide}><dt>Địa chỉ trung chuyển · {formatDemoPrice(selectedBooking.transferFee ?? 0)}</dt><dd>{selectedBooking.transferAddress}</dd></div> : <div><dt>Trung chuyển</dt><dd>Không đăng ký</dd></div>}
              <div><dt>Số lượng đồ gửi</dt><dd>{selectedBooking.parcelQuantity ?? 0}</dd></div>
              {selectedBooking.parcelNote ? <div className={styles.bookingDetailWide}><dt>Ghi chú đồ gửi</dt><dd>{selectedBooking.parcelNote}</dd></div> : null}
              {selectedBooking.providerTransaction ? <div><dt>Mã giao dịch thanh toán</dt><dd>{selectedBooking.providerTransaction}</dd></div> : null}
              {selectedBooking.refundAmount !== undefined ? <div><dt>Số tiền đã hoàn</dt><dd>{formatDemoPrice(selectedBooking.refundAmount)}</dd></div> : null}
              {selectedBooking.refundReference ? <div><dt>Mã hoàn tiền</dt><dd>{selectedBooking.refundReference}</dd></div> : null}
            </dl>
            {editingBooking ? <form className={styles.bookingEditForm} onSubmit={savePassenger}>
              <strong>Sửa thông tin khách và đồ gửi</strong>
              <div className={styles.customerFields}>
                <label><span>Họ và tên *</span><input required minLength={2} maxLength={100} autoComplete="name"
                  value={editingBooking.customerName} onChange={(event) => setEditingBooking({ ...editingBooking, customerName: event.target.value })} /></label>
                <label><span>Số điện thoại *</span><input type="tel" required maxLength={32} autoComplete="tel"
                  value={editingBooking.customerPhone} onChange={(event) => setEditingBooking({ ...editingBooking, customerPhone: event.target.value })} /></label>
                <label className={styles.wideField}><span>Email liên hệ</span><input type="email" maxLength={320} autoComplete="email"
                  value={editingBooking.customerEmail ?? ""} onChange={(event) => setEditingBooking({ ...editingBooking, customerEmail: event.target.value })} /></label>
                <PassengerServicesFields details={editingBooking} editing
                  onChange={(changes) => setEditingBooking({ ...editingBooking, ...changes })} />
              </div>
              <div className={styles.bookingDialogActions}>
                <button type="button" disabled={busy} onClick={() => { setError(""); setEditingBooking(null); }}>Bỏ thay đổi</button>
                <button type="submit" disabled={busy || !passengerInputsReady(editingBooking)}>Lưu thông tin</button>
              </div>
            </form> : null}
            {!editingBooking && selectedBooking.source !== "vnpay" && selectedBooking.refundStatus === "pending" && canRecordPayment ? <form className={styles.refundForm} onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              void updateBooking(selectedBooking.id, "record-refund", { amount: Number(fields.get("amount")), reference: String(fields.get("reference")) });
            }}>
              <p>Chỉ xác nhận sau khi đã hoàn tiền. Nhập số tiền thực trả và mã giao dịch hoặc số chứng từ tại quầy.</p>
              <label>Số tiền đã hoàn (₫)<input name="amount" type="number" min={1} max={selectedBooking.total} step={1} required /></label>
              <label>Mã giao dịch hoặc số chứng từ<input name="reference" minLength={2} maxLength={100} required /></label>
              <button disabled={busy} type="submit">Xác nhận đã hoàn tiền</button>
            </form> : null}
            {error ? <p role="alert">{error}</p> : null}
            <div className={styles.bookingDialogActions}>
              {contactHref(selectedBooking.customerPhone) ? <a href={contactHref(selectedBooking.customerPhone)}>Gọi khách hàng</a> : null}
              {!editingBooking && canCreateBooking && selectedBooking.status === "Đã giữ chỗ"
                ? <button disabled={busy} type="button" onClick={() => { setError(""); setEditingBooking(selectedBooking); }}>Sửa thông tin</button> : null}
              {!editingBooking && selectedBooking.source !== "vnpay" && selectedBooking.status === "Đã giữ chỗ" && selectedBooking.paymentStatus === "Chưa thanh toán"
                && selectedBooking.onlineStatus !== "pending" && selectedBooking.onlineStatus !== "review"
                ? <button disabled={!canRecordPayment || busy} onClick={() => updateBooking(selectedBooking.id, "record-payment", { cashAmount: cashDue })} type="button">{cashOrder ? "Xác nhận đã thu tiền mặt cả đơn" : "Ghi nhận đã thanh toán"}</button>
                : null}
              <button onClick={closeDetails} type="button">Đóng</button>
            </div>
          </div>
        ) : selectedHold ? (
          <div className={styles.bookingDialogCard}>
            <div className={styles.bookingDialogHeading}>
              <div><h2 id="booking-detail-title">Ghế {selectedHold.code}</h2><p>{selectedHold.trip.id}</p></div>
              <button aria-label="Đóng thông tin ghế" onClick={closeDetails} type="button">×</button>
            </div>
            <dl className={styles.bookingDetailGrid}>
              <div><dt>Trạng thái</dt><dd>Đang giữ chỗ</dd></div>
              <div><dt>Khởi hành</dt><dd>{formatTravelDate(selectedHold.trip.date)} · {selectedHold.trip.departure}</dd></div>
              <div className={styles.bookingDetailWide}><dt>Hành trình</dt><dd>{selectedRoute ? routeLabel(selectedRoute) : selectedHold.trip.routeId}</dd></div>
              <div><dt>Điểm đón</dt><dd>{selectedHold.trip.pickupPoint}</dd></div>
              <div><dt>Điểm trả</dt><dd>{selectedHold.trip.dropoffPoint}</dd></div>
            </dl>
            <p>Ghế này chưa có vé hành khách liên kết.</p>
            <div className={styles.bookingDialogActions}><button onClick={closeDetails} type="button">Đóng</button></div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
