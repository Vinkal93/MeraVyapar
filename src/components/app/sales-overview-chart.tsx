"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import type { DateRangePreset, SalesChartPoint } from "@/lib/dashboard-service";
import { CustomDropdown, type DropdownOption } from "@/components/ui/custom-dropdown";
import { ChartCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/primitives";

const CHART_FILTER_OPTIONS: DropdownOption<DateRangePreset>[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7days", label: "Last 7 Days" },
  { value: "last30days", label: "Last 30 Days" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "thisYear", label: "This Year" },
  { value: "thisFinancialYear", label: "This Financial Year" },
  { value: "custom", label: "Custom Range" },
];

function formatCompactInr(val: number): string {
  if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
  if (val >= 1000) return `₹${Math.round(val / 1000)}k`;
  return `₹${val}`;
}

export function SalesOverviewChart({
  points,
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomRangeChange,
}: {
  points: SalesChartPoint[];
  preset: DateRangePreset;
  onPresetChange: (p: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomRangeChange: (start: string, end: string) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const hasAnySales = points.some((p) => p.totalSales > 0);
  const maxVal = Math.max(1000, ...points.map((p) => p.totalSales));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxVal * r));

  const width = 560;
  const height = 190;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const coords = points.map((pt, idx) => {
    const x =
      points.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + plotH - (pt.totalSales / maxVal) * plotH;
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => {
      if (idx === 0) return `M ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
      const prev = coords[idx - 1];
      const cx = (prev.x + c.x) / 2;
      return `C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${c.y.toFixed(1)}, ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
    })
    .join(" ");

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const activePoint =
    hoveredIdx !== null && coords[hoveredIdx]
      ? coords[hoveredIdx]
      : coords.length > 0
        ? coords.reduce((best, cur) =>
            cur.pt.totalSales > best.pt.totalSales ? cur : best
          )
        : null;

  return (
    <ChartCard
      title="Sales Overview"
      icon={<BarChart3 className="h-4 w-4 text-[#172033]" aria-hidden="true" />}
      action={
        <CustomDropdown
          options={CHART_FILTER_OPTIONS}
          value={preset}
          onChange={onPresetChange}
          ariaLabel="Sales overview date filter"
        />
      }
      className="h-full"
    >
      {preset === "custom" && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#F7F8FA] p-2.5 border border-[#EAECF0]">
          <input
            type="date"
            aria-label="Start date"
            value={customStart}
            onChange={(e) => onCustomRangeChange(e.target.value, customEnd)}
            className="h-8 rounded-lg border border-[#EAECF0] bg-white px-2 text-[12px] text-[#172033]"
          />
          <span className="text-[12px] text-[#667085]">to</span>
          <input
            type="date"
            aria-label="End date"
            value={customEnd}
            onChange={(e) => onCustomRangeChange(customStart, e.target.value)}
            className="h-8 rounded-lg border border-[#EAECF0] bg-white px-2 text-[12px] text-[#172033]"
          />
        </div>
      )}

      {!hasAnySales ? (
        <EmptyState
          title="No sales data available for this period"
          description="Create a new sale invoice to see your daily sales trend here."
        />
      ) : (
        <div className="relative w-full">
          {activePoint && (
            <div className="mb-2 flex items-center justify-between rounded-xl bg-[#F7F8FA] px-3 py-1.5 text-[12px]">
              <span className="font-medium text-[#667085]">
                {activePoint.pt.label} • {activePoint.pt.invoiceCount} invoice
                {activePoint.pt.invoiceCount === 1 ? "" : "s"}
              </span>
              <span className="font-bold text-[#172033]">
                ₹{activePoint.pt.totalSales.toLocaleString("en-IN")}
              </span>
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-52 w-full overflow-visible"
            role="img"
            aria-label="Sales overview area chart"
          >
            <defs>
              <linearGradient id="salesChartArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3478F6" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#3478F6" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal grid & Y labels */}
            {yTicks.map((tick, idx) => {
              const y = padTop + plotH - (idx / (yTicks.length - 1)) * plotH;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#EAECF0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#98A2B3] text-[10px]"
                  >
                    {formatCompactInr(tick)}
                  </text>
                </g>
              );
            })}

            {/* Area & Line */}
            {areaPath && <path d={areaPath} fill="url(#salesChartArea)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#3478F6"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}

            {/* Data points & X labels */}
            {coords.map((c, idx) => {
              const showLabel =
                coords.length <= 10 ||
                idx === 0 ||
                idx === coords.length - 1 ||
                idx % Math.ceil(coords.length / 6) === 0;
              const isHighlighted = activePoint?.pt.date === c.pt.date;

              return (
                <g
                  key={c.pt.date}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <circle cx={c.x} cy={c.y} r="12" fill="transparent" />
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isHighlighted ? 5.5 : 4}
                    fill="#3478F6"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  {showLabel && (
                    <text
                      x={c.x}
                      y={height - 8}
                      textAnchor="middle"
                      className="fill-[#667085] text-[10px]"
                    >
                      {c.pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </ChartCard>
  );
}
