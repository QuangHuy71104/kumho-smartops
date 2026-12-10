"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { addOperatingDays } from "../../_lib/operating-time";
import { saveAttendanceAction, saveShiftAction } from "../actions";
import { shiftOptions, type Driver } from "../_lib/drivers";
import { dateTimeField, type AttendanceState, type WorkShift } from "../_lib/workforce";
import styles from "../Workforce.module.css";

function submitForm(event: FormEvent<HTMLFormElement>, action: (form: FormData) => void) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  startTransition(() => action(form));
}

export function DriverShiftForm({ drivers, shift, day, driverId }: {
  drivers: Driver[]; shift?: WorkShift; day: string; driverId?: string;
}) {
  const [error, action, pending] = useActionState(saveShiftAction.bind(null, shift?.id ?? ""), null);
  const [kind, setKind] = useState(shift?.shift ?? "Ca sáng");
  const [from, setFrom] = useState(shift ? dateTimeField(shift.startsAt) : day + "T06:00");
  const [until, setUntil] = useState(shift ? dateTimeField(shift.endsAt) : day + "T14:00");
  const lockedDriver = !!shift && shift.attendance !== "pending";
  return <form className={styles.editor} action={action} aria-busy={pending} onSubmit={(event) => submitForm(event, action)}>
    {shift && <input type="hidden" name="version" value={shift.version} />}
    {lockedDriver && <input type="hidden" name="driverId" value={shift.driverId} />}
    <fieldset disabled={pending}>
      <legend>{shift ? "Chỉnh sửa ca làm" : "Thông tin ca làm"}</legend>
      <label>Tài xế<select name={lockedDriver ? undefined : "driverId"} required disabled={lockedDriver} defaultValue={shift?.driverId ?? driverId ?? ""}>
        <option value="" disabled>Chọn tài xế</option>
        {drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name} · {driver.id}</option>)}
      </select>{lockedDriver && <small>Đã chấm công cho tài xế này.</small>}</label>
      <label>Loại ca<select name="shift" value={kind} onChange={(event) => {
        const choice = event.target.value as typeof kind;
        setKind(choice);
        if (shift || choice === "Linh hoạt") return;
        const date = from.slice(0, 10) || day;
        if (choice === "Ca đêm") { setFrom(date + "T22:00"); setUntil(addOperatingDays(date, 1) + "T06:00"); }
        else { setFrom(date + (choice === "Ca sáng" ? "T06:00" : "T14:00")); setUntil(date + (choice === "Ca sáng" ? "T14:00" : "T22:00")); }
      }}>{shiftOptions.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Bắt đầu (giờ Việt Nam)<input type="datetime-local" name="startsAt" required value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>Kết thúc (giờ Việt Nam)<input type="datetime-local" name="endsAt" required value={until} min={from} onChange={(event) => setUntil(event.target.value)} />
        <small>Ca qua đêm chọn ngày kế tiếp ở giờ kết thúc.</small></label>
      <label>Nơi làm việc<input name="location" required minLength={2} maxLength={160} defaultValue={shift?.location} /></label>
      <label>Nhiệm vụ hoặc tuyến<input name="duties" required minLength={2} maxLength={250} defaultValue={shift?.duties} /></label>
      <label className={styles.full}>Ghi chú<textarea name="note" rows={2} maxLength={500} defaultValue={shift?.note} /></label>
    </fieldset>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button type="submit" disabled={pending}>{pending ? "Đang lưu…" : "Lưu ca làm"}</button></div>
  </form>;
}

export function DriverAttendanceForm({ shift }: { shift: WorkShift }) {
  const [error, action, pending] = useActionState(saveAttendanceAction.bind(null, shift.id), null);
  const [status, setStatus] = useState<AttendanceState>(shift.attendance);
  return <form className={styles.editor} action={action} aria-busy={pending} onSubmit={(event) => submitForm(event, action)}>
    <input type="hidden" name="version" value={shift.version} />
    <fieldset disabled={pending}>
      <legend>Chấm công</legend>
      <label>Kết quả<select name="attendance" value={status} onChange={(event) => setStatus(event.target.value as AttendanceState)}>
        <option value="pending">Chưa chấm công</option><option value="present">Có mặt</option>
        <option value="absent">Vắng</option><option value="leave">Nghỉ phép</option>
      </select></label>
      {status === "present" && <>
        <label>Giờ vào thực tế<input type="datetime-local" name="checkedInAt" required defaultValue={dateTimeField(shift.checkedInAt)} /></label>
        <label>Giờ ra thực tế<input type="datetime-local" name="checkedOutAt" defaultValue={dateTimeField(shift.checkedOutAt)} />
          <small>Có thể để trống khi tài xế chưa kết ca.</small></label>
      </>}
      <label className={styles.full}>Ghi chú chấm công<textarea name="attendanceNote" rows={2} maxLength={500} defaultValue={shift.attendanceNote} /></label>
    </fieldset>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button type="submit" disabled={pending}>{pending ? "Đang lưu…" : "Lưu chấm công"}</button></div>
  </form>;
}
