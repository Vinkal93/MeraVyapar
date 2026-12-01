"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { CustomDropdown, type DropdownOption } from "./custom-dropdown";

const PAGE_SIZE_OPTIONS: DropdownOption<"10" | "25" | "50" | "100">[] = [
  { value: "10", label: "10 / page" },
  { value: "25", label: "25 / page" },
  { value: "50", label: "50 / page" },
  { value: "100", label: "100 / page" },
];

export function Pagination({
  page,
  pageSize,
  total,
  itemLabel = "items",
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  const pages: Array<number | "..."> = [];
  if (totalPages <= 5) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("...");
    for (
      let i = Math.max(2, page - 1);
      i <= Math.min(totalPages - 1, page + 1);
      i++
    ) {
      pages.push(i);
    }
    if (page < totalPages - 2) pages.push("...");
    pages.push(totalPages);
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-3">
      <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#667085]">
        <span>
          Showing <strong className="text-[#172033]">{start}–{end}</strong> of{" "}
          <strong className="text-[#172033]">{total}</strong> {itemLabel}
        </span>
        {onPageSizeChange && (
          <CustomDropdown
            align="left"
            ariaLabel="Rows per page"
            value={String(pageSize) as "10" | "25" | "50" | "100"}
            onChange={(v) => onPageSizeChange(Number(v))}
            options={PAGE_SIZE_OPTIONS}
          />
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAECF0] bg-white text-[#667085] hover:bg-[#F7F8FA] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        {pages.map((p, idx) =>
          p === "..." ? (
            <span
              key={`dots-${idx}`}
              className="px-1.5 text-[12px] text-[#98A2B3]"
            >
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-current={p === page ? "page" : undefined}
              className={`flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                p === page
                  ? "bg-[#172033] text-white"
                  : "border border-[#EAECF0] bg-white text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033]"
              }`}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAECF0] bg-white text-[#667085] hover:bg-[#F7F8FA] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
