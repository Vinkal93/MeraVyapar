import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

export function PageContainer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6 ${className}`}>
      {children}
    </div>
  );
}

export function PageHeading({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#172033]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-[13px] sm:text-[14px] text-[#667085]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5">{actions}</div>}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface CustomButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
}

const BTN_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-[#172033] text-white hover:bg-[#24314D] shadow-xs disabled:opacity-60",
  secondary:
    "bg-white text-[#172033] border border-[#EAECF0] hover:bg-[#F7F8FA] disabled:opacity-60",
  ghost:
    "bg-transparent text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033]",
  danger:
    "bg-[#EF4444] text-white hover:bg-[#DC2626] shadow-xs disabled:opacity-60",
};

export function CustomButton({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: CustomButtonProps) {
  const sizeCls = size === "sm" ? "h-9 px-3.5 text-xs" : "h-10 px-4 text-[13px]";
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed ${sizeCls} ${BTN_VARIANTS[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

type BadgeTone = "blue" | "green" | "purple" | "orange" | "red" | "neutral";

const BADGE_TONES: Record<BadgeTone, string> = {
  blue: "bg-[#EFF6FF] text-[#3478F6]",
  green: "bg-[#ECFDF5] text-[#10B981]",
  purple: "bg-[#F5F0FF] text-[#8B5CF6]",
  orange: "bg-[#FFF7ED] text-[#F59E0B]",
  red: "bg-[#FEF2F2] text-[#EF4444]",
  neutral: "bg-[#F7F8FA] text-[#667085] border border-[#EAECF0]",
};

export function CustomBadge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function CustomAvatar({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  const sizeCls =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
        ? "h-11 w-11 text-sm"
        : "h-9 w-9 text-xs";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#172033] font-bold text-white ${sizeCls}`}
      aria-hidden="true"
    >
      {initials || "MV"}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EAECF0] bg-[#FAFBFD] px-4 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3478F6]">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-[14px] font-semibold text-[#172033]">{title}</p>
      <p className="mt-1 max-w-xs text-[12px] text-[#667085]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ className = "h-24 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-2xl bg-[#EAECF0]/70 ${className}`}
    />
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#FEE2E2] bg-[#FEF2F2]/70 px-4 py-7 text-center">
      <AlertCircle className="h-6 w-6 text-[#EF4444]" aria-hidden="true" />
      <p className="mt-2 text-[13px] font-semibold text-[#172033]">{message}</p>
      {onRetry && (
        <CustomButton
          variant="secondary"
          size="sm"
          onClick={onRetry}
          className="mt-3"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry</span>
        </CustomButton>
      )}
    </div>
  );
}

export function CustomTooltip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#172033] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:opacity-100"
      >
        {label}
      </span>
    </div>
  );
}

export function CustomTable({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#EAECF0] bg-white">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-[#EAECF0] bg-[#F7F8FA]">
            {headers.map((h) => (
              <th
                key={h}
                className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#667085]"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EAECF0] text-[13px] text-[#172033]">
          {children}
        </tbody>
      </table>
    </div>
  );
}
