"use client";

import { Download, Printer } from "lucide-react";

export function PdfDownloadButton({
  label = "Download PDF",
  variant = "primary",
}: {
  label?: string;
  variant?: "primary" | "secondary";
}) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`print:hidden inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
        variant === "primary"
          ? "bg-[#171C31] text-white hover:bg-[#252C49]"
          : "border border-[#DCE3F0] bg-white text-[#171C31] hover:bg-[#F7F9FF]"
      }`}
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
      <Printer className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
    </button>
  );
}
