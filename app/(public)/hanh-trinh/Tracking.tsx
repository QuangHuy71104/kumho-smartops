"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
export default function Tracking() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 25000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
