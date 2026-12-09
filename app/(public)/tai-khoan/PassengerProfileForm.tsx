"use client";

import { bookingPath } from "../../../lib/booking-demo-path";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import AddressPicker from "../../_components/AddressPicker";
import { PHONE_PATTERN } from "../../../lib/passenger-contact";
import ProfileAvatar from "../_components/ProfileAvatar";
import { usePublicLanguage } from "../_components/PublicPreferences";
import { avatarTypes, genderOptions, MAX_AVATAR_BYTES, type PassengerProfile, type ProfileGender } from "../_lib/account-profile";
import { translator } from "../_lib/language";
import shared from "../public.module.css";
import styles from "./profile.module.css";

const genderLabels: Record<ProfileGender, string> = {
  male: "Nam", female: "Nữ", other: "Khác", undisclosed: "Không muốn cung cấp",
};

type Feedback = { success: boolean; message: string; forAvatar?: boolean };

export default function PassengerProfileForm({ profile, email, today, next }: {
  profile: PassengerProfile; email: string; today: string; next?: string;
}) {
  const t = translator(usePublicLanguage());
  const router = useRouter();
  const avatarInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [address, setAddress] = useState({ address: profile.address, point: profile.addressPoint });

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function pickAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setPreview(null);
      return;
    }
    const message = file.size > MAX_AVATAR_BYTES ? "Ảnh đại diện phải có dung lượng tối đa 1 MB."
      : !file.size || !avatarTypes.includes(file.type) ? "Hãy chọn ảnh JPEG hoặc PNG hợp lệ." : null;
    if (message) {
      event.target.value = "";
      setPreview(null);
      setFeedback({ success: false, message, forAvatar: true });
      return;
    }
    setFeedback(null);
    setPreview(URL.createObjectURL(file));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    if (address.point) fields.set("addressPoint", JSON.stringify(address.point));
    setFeedback(null);
    setPending(true);
    try {
      const response = await fetch(bookingPath("/api/customer/profile"), { method: "POST", body: fields });
      if (!response.ok) {
        const problem: { detail?: string } | null = await response.json().catch(() => null);
        setFeedback({ success: false, message: problem?.detail ?? "Không thể cập nhật hồ sơ. Vui lòng thử lại." });
        return;
      }
      if (avatarInput.current) avatarInput.current.value = "";
      setFeedback({ success: true, message: "Đã cập nhật hồ sơ." });
      if (next && next !== "/tai-khoan") router.replace(next);
      else router.refresh();
    } catch {
      setFeedback({ success: false, message: "Không thể cập nhật hồ sơ. Vui lòng thử lại." });
    } finally {
      setPending(false);
    }
  }

  return <form className={styles.profileForm} onSubmit={saveProfile} aria-labelledby="profile-title" aria-busy={pending}>
    <fieldset className={styles.fields} disabled={pending}>
      <div className={styles.photoArea}>
        <ProfileAvatar name={profile.name} src={preview ?? profile.avatarUrl} size={164} label={t("Ảnh đại diện")} className={styles.avatar} />
        <label className={styles.photoPicker}>
          <span>{t("Chọn ảnh")}</span>
          <input className={shared.srOnly} ref={avatarInput} type="file" name="avatar" accept={avatarTypes.join(",")} onChange={pickAvatar} aria-describedby="avatar-hint" />
        </label>
        <p id="avatar-hint">{t("JPEG hoặc PNG, tối đa 1 MB.")}</p>
        {feedback?.forAvatar ? <p className={styles.feedback} data-success="false" role="alert">{t(feedback.message)}</p> : null}
      </div>
      <div className={styles.details}>
        <label><span>{t("Họ và tên")}</span><input name="name" autoComplete="name" defaultValue={profile.name} minLength={2} maxLength={100} required /></label>
        <label><span>{t("Số điện thoại")}</span><input name="phone" type="tel" autoComplete="tel" defaultValue={profile.phone} pattern={PHONE_PATTERN} maxLength={32} required /></label>
        <label>
          <span>{t("Giới tính")}</span>
          <select name="gender" defaultValue={profile.gender} required>
            <option value="">{t("Chưa chọn")}</option>
            {genderOptions.map((value) => <option value={value} key={value}>{t(genderLabels[value])}</option>)}
          </select>
        </label>
        <div className={styles.emailField}>
          <label><span>Email</span><input type="email" autoComplete="email" readOnly value={email} aria-describedby="profile-email-hint" /></label>
          <small id="profile-email-hint">{t("Email lấy từ tài khoản đăng nhập.")}</small>
        </div>
        <label><span>{t("Ngày sinh")}</span><input name="birthDate" type="date" autoComplete="bday" min="1900-01-01" max={today} defaultValue={profile.birthDate} required /></label>
        <label><span>{t("Nghề nghiệp")}</span><input name="occupation" defaultValue={profile.occupation} minLength={2} maxLength={100} required /></label>
        <div className={styles.fullRow}><AddressPicker label={t("Địa chỉ")} name="address" value={address} onChange={setAddress} t={t} /></div>
        <div className={`${styles.fullRow} ${styles.actions}`}>
          <button type="submit" className={shared.primary} disabled={pending}>{t(pending ? "Đang cập nhật…" : "Cập nhật")}</button>
          {feedback && !feedback.forAvatar ? <p className={styles.feedback} data-success={feedback.success} role={feedback.success ? "status" : "alert"}>{t(feedback.message)}</p> : null}
        </div>
      </div>
    </fieldset>
  </form>;
}
