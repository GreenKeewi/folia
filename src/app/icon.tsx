import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#3f533b",
          borderRadius: 8,
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 16 16"
          fill="none"
          stroke="#f2f5ef"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M13.5 2.5c.6 6.2-3.4 10.3-9 9.7C3.9 6.6 7.4 2.5 13.5 2.5Z" />
          <path d="M4.5 12.2c1.6-3.6 4-6.2 7-7.7" />
        </svg>
      </div>
    ),
    size,
  );
}
