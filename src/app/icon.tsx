import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** The vinta sail, rendered to PNG at build time for stores and home screens. */
export default function Icon() {
  const bands = ["#e0322b", "#f2731f", "#ffc324", "#17a06b", "#1487c9", "#6c3fa8"];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#072a33",
        }}
      >
        <svg width="512" height="512" viewBox="0 0 32 32">
          <clipPath id="s">
            <path d="M7.5 25.5 L25 4.5 L25 25.5 Z" />
          </clipPath>
          <g clipPath="url(#s)">
            {bands.map((color, i) => (
              <rect key={color} x="6" y={4.5 + i * 3.5} width="20" height="3.6" fill={color} />
            ))}
          </g>
          <path d="M25 3.5 V26" stroke="#eaf2f1" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <path d="M3.5 26.5 Q16 31 28.5 26.5" stroke="#eaf2f1" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </svg>
      </div>
    ),
    size,
  );
}
