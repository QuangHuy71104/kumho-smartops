"use client";
import { useEffect, useState } from "react";
import { bookingPath } from "../../../lib/booking-demo-path";
export default function Position({ trip }: { trip: string }) {
  const [on, setOn] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!on) return;
    if (!navigator.geolocation) return;
    let last = 0;
    const id = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        if (Date.now() - last < 15000) return;
        last = Date.now();
        try {
          const res = await fetch(bookingPath("/api/manager/position"), {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ trip, lat: coords.latitude, lng: coords.longitude }),
          });
          if (!res.ok) throw new Error();
          setNote("Vị trí gần nhất · " + new Date().toLocaleTimeString("vi"));
        } catch {
          setNote("Không thể cập nhật vị trí. Kiểm tra kết nối và chuyến.");
        }
      },
      () => {
        setNote("Không đọc được GPS. Kiểm tra quyền vị trí.");
        setOn(false);
      },
      { maximumAge: 10000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [trip, on]);
  return (
    <div>
      <p>
        Khi mở trang và bật chia sẻ, hành khách có vé đã thanh toán sẽ thấy vị trí gần nhất của xe trong tối đa 3
        phút.
      </p>
      <button
        type="button"
        onClick={() => {
          if (!navigator.geolocation) {
            setNote("Thiết bị không hỗ trợ định vị.");
            return;
          }
          setOn(!on);
          setNote("");
        }}
      >
        {on ? "Dừng chia sẻ" : "Chia sẻ vị trí xe"}
      </button>
      <small role="status">{note}</small>
    </div>
  );
}
