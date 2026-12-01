import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
}

export function BrandLogo({ href = "/", compact = false }: BrandLogoProps) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 group focus-visible:rounded-lg"
      aria-label="Mera Vyapar Home"
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF1FF] border border-[#DCE7FE] shadow-xs transition-transform duration-200 group-hover:scale-[1.03]">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect x="3" y="14" width="3.5" height="6" rx="1" fill="#171C31" />
          <rect x="8.5" y="10" width="3.5" height="10" rx="1" fill="#171C31" />
          <rect x="14" y="6" width="3.5" height="14" rx="1" fill="#3978F6" />
          <path
            d="M4 11.5L10 6.5L13.5 9L20.5 3.5M20.5 3.5H16.5M20.5 3.5V7.5"
            stroke="#3978F6"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-extrabold tracking-tight text-[#171C31] ${
            compact ? "text-base" : "text-[17px]"
          }`}
        >
          Mera
        </span>
        <span
          className={`font-bold tracking-tight text-[#171C31] ${
            compact ? "text-sm" : "text-[15px]"
          }`}
        >
          Vyapar
        </span>
      </span>
    </Link>
  );
}
