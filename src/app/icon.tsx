import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** The jeepney on a maroon tile, with the gold corner stripe — for tabs, stores and home screens. */
export default async function Icon() {
  const png = await readFile(join(process.cwd(), "public/brand/app-icon.png"));
  const src = `data:image/png;base64,${png.toString("base64")}`;
  return new ImageResponse(
    (
      // eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img only
      <img src={src} width={512} height={512} alt="" />
    ),
    size,
  );
}
