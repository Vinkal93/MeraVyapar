"use client";

import { useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import { CustomModal } from "./custom-modal";

export type PastelTone = "blue" | "green" | "purple" | "orange" | "red";

const CARD_TONE_STYLES: Record<
  PastelTone,
  {
    bg: string;
    iconBg: string;
    iconText: string;
    stroke: string;
    border: string;
  }
> = {
  blue: {
    bg: "bg-gradient-to-br from-[#F4F8FF] to-[#EFF6FF]",
    iconBg: "bg-[#DCEAFE]",
    iconText: "text-[#3478F6]",
    stroke: "#3478F6",
    border: "border-[#E3EEFF]",
  },
  green: {
    bg: "bg-gradient-to-br from-[#F3FCF8] to-[#ECFDF5]",
    iconBg: "bg-[#D1FAE5]",
    iconText: "text-[#10B981]",
    stroke: "#10B981",
    border: "border-[#DCFCE7]",
  },
  purple: {
    bg: "bg-gradient-to-br from-[#F9F6FF] to-[#F5F0FF]",
    iconBg: "bg-[#EDE9FE]",
    iconText: "text-[#8B5CF6]",
    stroke: "#8B5CF6",
    border: "border-[#EDE9FE]",
  },
  orange: {
    bg: "bg-gradient-to-br from-[#FFFBF4] to-[#FFF7ED]",
    iconBg: "bg-[#FFEDD5]",
    iconText: "text-[#F59E0B]",
    stroke: "#F59E0B",
    border: "border-[#FFEDD5]",
  },
  red: {
    bg: "bg-gradient-to-br from-[#FFF6F6] to-[#FEF2F2]",
    iconBg: "bg-[#FEE2E2]",
    iconText: "text-[#EF4444]",
    stroke: "#EF4444",
    border: "border-[#FECACA]",
  },
};

export function StatChangeIndicator({
  changePct,
  suffix = "",
}: {
  changePct: number | null;
  suffix?: string;
}) {
  if (changePct === null) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#667085]">
        <Minus className="h-3 w-3" aria-hidden="true" />
        New{suffix ? ` ${suffix}` : ""}
      </span>
    );
  }

  const isPositive = changePct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
        isPositive ? "text-[#10B981]" : "text-[#EF4444]"
      }`}
    >
      {isPositive ? (
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {isPositive ? "+" : ""}
      {changePct}%{suffix ? ` ${suffix}` : ""}
    </span>
  );
}

function buildSparklinePath(values: number[]): string {
  if (values.length === 0) return "";
  if (values.length === 1) return "M 0 18 L 72 18";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values
    .map((v, idx) => {
      const x = (idx / (values.length - 1)) * 72;
      const y = 26 - ((v - min) / range) * 20;
      return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export interface StatCardDetail {
  source?: string;
  formula?: string;
  rows?: Array<{ label: string; value: string; note?: string }>;
}

export function StatCard({
  title,
  value,
  subtext,
  changePct,
  tone,
  icon,
  sparkline = [],
  compact = false,
  details,
  onClick,
}: {
  title: string;
  value: string;
  subtext?: string;
  changePct?: number | null;
  tone: PastelTone;
  icon: ReactNode;
  sparkline?: number[];
  compact?: boolean;
  details?: StatCardDetail;
  onClick?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const styles = CARD_TONE_STYLES[tone];
  const path = buildSparklinePath(sparkline);

  function handleCardClick() {
    if (onClick) {
      onClick();
    } else {
      setOpen(true);
    }
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={handleCardClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleCardClick();
          }
        }}
        title={`Click to view ${title} breakdown`}
        className={`group relative cursor-pointer overflow-hidden rounded-2xl border ${styles.border} ${styles.bg} ${
          compact ? "p-3.5" : "p-4 sm:p-5"
        } shadow-[0_2px_10px_rgba(23,32,51,0.02)] transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(23,32,51,0.07)]`}
      >
        <div className="flex items-center gap-3.5">
        <span
          className={`flex shrink-0 items-center justify-center rounded-xl ${styles.iconBg} ${styles.iconText} ${
            compact ? "h-10 w-10" : "h-11 w-11"
          }`}
        >
          {icon}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-medium text-[#667085]">
            {title}
          </p>
          <p
            className={`mt-0.5 truncate font-bold tracking-tight text-[#172033] ${
              compact ? "text-[18px] sm:text-[20px]" : "text-[21px] sm:text-[23px]"
            }`}
          >
            {value}
          </p>
          <div className="mt-0.5 flex items-center gap-2">
            {changePct !== undefined && (
              <StatChangeIndicator changePct={changePct} />
            )}
            {subtext && (
              <span className="truncate text-[11px] font-medium text-[#667085]">
                {subtext}
              </span>
            )}
          </div>
        </div>

        {!compact && path && (
          <svg
            width="64"
            height="28"
            viewBox="0 0 72 30"
            className="hidden 2xl:block shrink-0"
            aria-hidden="true"
          >
            <path
              d={path}
              fill="none"
              stroke={styles.stroke}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>

    <CustomModal
      open={open}
      onClose={() => setOpen(false)}
      title={`${title} — Breakdown`}
      subtitle={subtext || "Live calculation from business database records"}
    >
      <div className="space-y-4 text-[13px]">
        <div className="flex items-center justify-between rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] p-4">
          <div className="flex items-center gap-3">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${styles.iconBg} ${styles.iconText}`}>
              {icon}
            </span>
            <div>
              <p className="text-[11px] font-medium text-[#667085]">{title}</p>
              <p className="text-[22px] font-extrabold text-[#172033]">{value}</p>
            </div>
          </div>
          {changePct !== undefined && <StatChangeIndicator changePct={changePct} />}
        </div>

        {(details?.source || details?.formula) && (
          <div className="space-y-2 rounded-xl border border-[#E3EEFF] bg-[#F4F8FF] p-3.5 text-[12px] text-[#175CD3]">
            {details.source && (
              <p className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Data Source:</strong> {details.source}
                </span>
              </p>
            )}
            {details.formula && (
              <p className="pl-5">
                <strong>Formula:</strong> {details.formula}
              </p>
            )}
          </div>
        )}

        {details?.rows && details.rows.length > 0 ? (
          <div className="divide-y divide-[#EAECF0] rounded-xl border border-[#EAECF0] bg-white">
            {details.rows.map((r, i) => (
              <div key={i} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <p className="font-medium text-[#172033]">{r.label}</p>
                  {r.note && <p className="text-[11px] text-[#667085]">{r.note}</p>}
                </div>
                <span className="font-bold text-[#172033]">{r.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3.5 text-[12px] text-[#667085]">
            This figure is aggregated in real time from finalized records in your active business workspace.
          </p>
        )}
      </div>
    </CustomModal>
    </>
  );
}

export function ChartCard({
  title,
  icon,
  action,
  children,
  className = "",
}: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex flex-col rounded-2xl border border-[#EAECF0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_rgba(23,32,51,0.02)] ${className}`}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="text-[#172033] shrink-0">{icon}</span>}
          <h2 className="truncate text-[15px] sm:text-[16px] font-semibold text-[#172033]">
            {title}
          </h2>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  );
}
