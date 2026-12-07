"use client";

import { bookingPath } from "../../../lib/booking-demo-path";

import Image from "next/image";
import { useState } from "react";
import { profileInitials } from "../_lib/account-profile";

export default function ProfileAvatar({ name, src, label, size, className }: {
  name: string; src?: string | null; label?: string; size: number; className: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return <span className={className} aria-hidden={label ? undefined : true}>
    {src && src !== failed
      ? <Image src={src.startsWith("/") ? bookingPath(src) : src} width={size} height={size} alt={label ?? ""} unoptimized onError={() => setFailed(src)} />
      : <span role={label ? "img" : undefined} aria-label={label}>{profileInitials(name)}</span>}
  </span>;
}
