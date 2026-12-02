import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export function GET(req: NextRequest) {
  const sizeParam = Number(req.nextUrl.searchParams.get("size") || "512");
  const size = sizeParam === 192 ? 192 : 512;
  const radius = Math.round(size * 0.22);
  const fontSize = Math.round(size * 0.42);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #3478F6 0%, #1D4ED8 100%)",
          borderRadius: `${radius}px`,
          color: "#FFFFFF",
          fontFamily: "sans-serif",
          fontWeight: 800,
          fontSize: `${fontSize}px`,
          letterSpacing: "-0.04em",
        }}
      >
        MV
      </div>
    ),
    { width: size, height: size }
  );
}
