import type { NextConfig } from "next";
import { BOOKING_DEMO_PATH, BOOKING_RUNTIME_ORIGIN, bookingBasePath, LEGACY_BOOKING_DEMO_PATH, VNPAY_CALLBACK_PATH } from "./lib/booking-demo-path.ts";

const isDevelopment = process.env.NODE_ENV === "development";
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "font-src 'self' data:",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
  ...(isDevelopment ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["pdfmake","exceljs"],
  basePath: bookingBasePath,
  async rewrites() {
    if (bookingBasePath) return [];
    const onlineBooking = BOOKING_RUNTIME_ORIGIN + BOOKING_DEMO_PATH;
    return {
      beforeFiles: [
        { source: `${VNPAY_CALLBACK_PATH}/:callback(ipn|return)`, destination: `${onlineBooking}${VNPAY_CALLBACK_PATH}/:callback` },
        { source: `${LEGACY_BOOKING_DEMO_PATH}${VNPAY_CALLBACK_PATH}/ipn`, destination: `${onlineBooking}${VNPAY_CALLBACK_PATH}/ipn` },
      ],
      afterFiles: [{ source: `${BOOKING_DEMO_PATH}/:path*`, destination: `${onlineBooking}/:path*` }],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Origin-Agent-Cluster", value: "?1" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
      {
        source: "/quan-tri/van-hanh",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()" }],
      },
      {
        source: "/ve-xe/quet-ve",
        headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" }],
      },
    ];
  },
};

export default nextConfig;
