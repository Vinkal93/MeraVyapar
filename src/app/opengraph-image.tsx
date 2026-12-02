import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background: "linear-gradient(135deg, #F4F8FF 0%, #FFFFFF 55%, #EEF4FF 100%)",
          color: "#101828",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
          }}
        >
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              background: "#3478F6",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              fontWeight: 800,
            }}
          >
            MV
          </div>
          <div style={{ fontSize: "30px", fontWeight: 800, color: "#101828" }}>
            Mera Vyapar
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: "56px", fontWeight: 800, lineHeight: 1.15 }}>
            Billing, GST & Inventory Management Software
          </div>
          <div style={{ fontSize: "26px", color: "#475467", maxWidth: "920px" }}>
            Sab Kuch, Ek Software Mein — Built for Indian Retail Shops, Wholesalers, Supermarkets & Multi-Branch Businesses.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
            fontSize: "20px",
            fontWeight: 600,
            color: "#3478F6",
          }}
        >
          <span>GST & Non-GST Billing</span>
          <span>•</span>
          <span>Real-Time Stock</span>
          <span>•</span>
          <span>Double-Entry Accounts</span>
          <span>•</span>
          <span>7-Day Free Trial</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
