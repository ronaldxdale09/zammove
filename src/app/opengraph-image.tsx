import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "ZamMove — know which jeepney to take in Zamboanga City";

export default function OpengraphImage() {
  const bands = ["#5c0f23", "#e0a12e"];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#7d1631",
          color: "#fff8f2",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", height: 14 }}>
          {bands.map((c, i) => (
            <div key={c} style={{ background: c, flexGrow: [3.5, 1][i] }} />
          ))}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            flexGrow: 1,
            padding: "0 84px",
          }}
        >
          <div style={{ fontSize: 26, letterSpacing: 6, color: "#e0a12e", fontWeight: 700 }}>
            ZAMBOANGA CITY
          </div>
          <div style={{ fontSize: 96, fontWeight: 800, marginTop: 18, lineHeight: 1.05 }}>
            Know which jeepney
          </div>
          <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.05, color: "#f2c46b" }}>
            before you leave.
          </div>
          <div style={{ fontSize: 32, marginTop: 30, color: "#f2d6d9" }}>
            ZamMove · routes, loading points, live arrivals
          </div>
        </div>
      </div>
    ),
    size,
  );
}
