import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "ZamMove — know which jeepney to take in Zamboanga City";

export default function OpengraphImage() {
  const bands = ["#e0322b", "#f2731f", "#ffc324", "#17a06b", "#1487c9", "#6c3fa8"];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#072a33",
          color: "#eaf2f1",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", height: 14 }}>
          {bands.map((c, i) => (
            <div key={c} style={{ background: c, flexGrow: [1.15, 0.8, 1.35, 0.7, 1.1, 0.9][i] }} />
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
          <div style={{ fontSize: 26, letterSpacing: 6, color: "#ffc324", fontWeight: 700 }}>
            ZAMBOANGA CITY
          </div>
          <div style={{ fontSize: 96, fontWeight: 800, marginTop: 18, lineHeight: 1.05 }}>
            Know which jeepney
          </div>
          <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.05, color: "#f2731f" }}>
            before you leave.
          </div>
          <div style={{ fontSize: 32, marginTop: 30, color: "#8fa9a9" }}>
            ZamMove · routes, loading points, live arrivals
          </div>
        </div>
      </div>
    ),
    size,
  );
}
