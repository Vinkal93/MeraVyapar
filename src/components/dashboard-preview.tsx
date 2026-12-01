"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  LayoutDashboard,
  Package,
  Search,
  Settings,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";

const SIDEBAR_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "sales", label: "Sales", icon: ShoppingBag },
  { id: "purchase", label: "Purchase", icon: Package },
  { id: "inventory", label: "Inventory", icon: Boxes },
  { id: "customers", label: "Customers", icon: Users },
  { id: "suppliers", label: "Suppliers", icon: Truck },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

const CHART_DATA = {
  "Last 7 Days": {
    highlightLabel: "Peak Day",
    highlightValue: "₹20,750",
    points: "M 0 68 C 35 66, 60 40, 95 44 C 130 48, 155 24, 195 30 C 235 36, 265 18, 305 22 C 330 25, 345 48, 360 54",
    area: "M 0 68 C 35 66, 60 40, 95 44 C 130 48, 155 24, 195 30 C 235 36, 265 18, 305 22 C 330 25, 345 48, 360 54 L 360 92 L 0 92 Z",
    dotX: 195,
    dotY: 30,
  },
  "Last 30 Days": {
    highlightLabel: "Monthly Avg",
    highlightValue: "₹34,400",
    points: "M 0 74 C 40 58, 70 50, 105 38 C 140 26, 170 36, 205 20 C 240 12, 275 28, 310 18 C 335 12, 350 22, 360 28",
    area: "M 0 74 C 40 58, 70 50, 105 38 C 140 26, 170 36, 205 20 C 240 12, 275 28, 310 18 C 335 12, 350 22, 360 28 L 360 92 L 0 92 Z",
    dotX: 205,
    dotY: 20,
  },
} as const;

type PeriodKey = keyof typeof CHART_DATA;

export function DashboardPreview() {
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [period, setPeriod] = useState<PeriodKey>("Last 7 Days");
  const prefersReducedMotion = useReducedMotion();

  const chart = CHART_DATA[period];

  return (
    <motion.div
      id="product-preview"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto w-full max-w-[600px] lg:max-w-none"
    >
      {/* Floating top-right pill */}
      <div className="mb-3 flex items-center justify-between gap-2 sm:justify-end">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8ECF4] bg-white/95 px-3 py-1 text-[11px] font-medium text-[#68738A] shadow-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#3978F6]" aria-hidden="true" />
          Illustrative Product Preview (Sample Data)
        </span>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#E8ECF4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#171C31] shadow-[0_8px_24px_rgba(23,28,49,0.08)]">
          <span aria-hidden="true">🚀</span>
          Simple. Powerful. Made for India
        </span>
      </div>

      {/* Main Dashboard Card */}
      <div className="relative rounded-2xl border border-[#E2E8F5] bg-white p-2.5 sm:p-3.5 shadow-[0_24px_60px_-15px_rgba(23,28,49,0.14)] lg:transform lg:-rotate-1 transition-transform duration-300 hover:lg:rotate-0">
        <div className="grid grid-cols-1 sm:grid-cols-[136px_1fr] overflow-hidden rounded-xl border border-[#EDF1F9] bg-[#FAFBFD]">
          {/* Sidebar */}
          <aside className="hidden sm:flex flex-col justify-between border-r border-[#EDF1F9] bg-white p-3">
            <div>
              <div className="mb-4 flex items-center gap-2 px-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#EAF1FF] text-[11px] font-extrabold text-[#3978F6]">
                  MV
                </span>
                <span className="text-xs font-bold text-[#171C31]">
                  Mera Vyapar
                </span>
              </div>

              <ul className="space-y-1">
                {SIDEBAR_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                          isActive
                            ? "bg-[#EAF1FF] text-[#3978F6] font-semibold"
                            : "text-[#68738A] hover:bg-[#F7F9FF] hover:text-[#171C31]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="mt-4 rounded-lg bg-[#F7F9FF] p-2 border border-[#E8ECF4]">
              <p className="text-[10px] font-semibold text-[#171C31]">
                Sample Workspace
              </p>
              <p className="text-[9px] text-[#68738A]">Retail & GST Mode</p>
            </div>
          </aside>

          {/* Main Dashboard Area */}
          <div className="flex flex-col gap-3 p-3 sm:p-4 bg-[#F7F9FF]/65">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-[#E8ECF4] bg-white px-2.5 py-1.5 text-[11px] text-[#68738A]">
                <Search className="h-3.5 w-3.5 text-[#8A94A6]" aria-hidden="true" />
                <span className="truncate">Search invoices, items, parties...</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8ECF4] bg-white text-[#68738A]">
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#3978F6] text-[10px] font-bold text-white">
                  BO
                </span>
              </div>
            </div>

            {/* Welcome Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8ECF4] bg-white px-3.5 py-2.5">
              <div>
                <p className="text-xs sm:text-[13px] font-bold text-[#171C31]">
                  Welcome back, Business Owner!
                </p>
                <p className="text-[10px] text-[#68738A]">
                  Grow your business with Mera Vyapar • Sample Preview
                </p>
              </div>
              <span className="rounded-full bg-[#E9F9F1] px-2.5 py-0.5 text-[10px] font-semibold text-[#20B47A]">
                GST Ready
              </span>
            </div>

            {/* 4 Metric Cards */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl border border-[#E8ECF4] bg-white p-2.5">
                <p className="text-[10px] font-medium text-[#68738A]">
                  Total Sales
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#171C31]">
                  ₹48,750
                </p>
                <p className="mt-0.5 text-[10px] font-semibold text-[#20B47A]">
                  +12% sample
                </p>
              </div>

              <div className="rounded-xl border border-[#E8ECF4] bg-white p-2.5">
                <p className="text-[10px] font-medium text-[#68738A]">
                  Total Purchase
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#171C31]">
                  ₹32,200
                </p>
                <p className="mt-0.5 text-[10px] font-semibold text-[#3978F6]">
                  +8% sample
                </p>
              </div>

              <div className="rounded-xl border border-[#E8ECF4] bg-white p-2.5">
                <p className="text-[10px] font-medium text-[#68738A]">
                  Net Profit
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#171C31]">
                  ₹16,550
                </p>
                <p className="mt-0.5 text-[10px] font-semibold text-[#20B47A]">
                  +18% sample
                </p>
              </div>

              <div className="rounded-xl border border-[#E8ECF4] bg-white p-2.5">
                <p className="text-[10px] font-medium text-[#68738A]">
                  Stock Items
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#171C31]">842</p>
                <p className="mt-0.5 text-[10px] font-semibold text-[#6D5AE6]">
                  In stock
                </p>
              </div>
            </div>

            {/* Sales Overview Chart */}
            <div className="rounded-xl border border-[#E8ECF4] bg-white p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <TrendingUp
                    className="h-3.5 w-3.5 text-[#3978F6]"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-bold text-[#171C31]">
                    Sales Overview
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPeriod((p) =>
                      p === "Last 7 Days" ? "Last 30 Days" : "Last 7 Days"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8ECF4] bg-[#F7F9FF] px-2.5 py-1 text-[10px] font-semibold text-[#171C31] hover:bg-[#EAF1FF]"
                  aria-label="Toggle sample chart period"
                >
                  <span>{period}</span>
                  <ChevronDown className="h-3 w-3 text-[#68738A]" aria-hidden="true" />
                </button>
              </div>

              <div className="relative h-24 w-full">
                <svg
                  viewBox="0 0 360 92"
                  className="h-full w-full overflow-visible"
                  role="img"
                  aria-label={`Illustrative sales overview chart for ${period}`}
                >
                  <defs>
                    <linearGradient id="mvChartFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3978F6" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#3978F6" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  <line
                    x1="0"
                    y1="25"
                    x2="360"
                    y2="25"
                    stroke="#EDF1F9"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1="0"
                    y1="55"
                    x2="360"
                    y2="55"
                    stroke="#EDF1F9"
                    strokeDasharray="3 3"
                  />
                  <path d={chart.area} fill="url(#mvChartFill)" />
                  <path
                    d={chart.points}
                    fill="none"
                    stroke="#3978F6"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={chart.dotX}
                    cy={chart.dotY}
                    r="4.5"
                    fill="#3978F6"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                </svg>

                {/* Tooltip callout */}
                <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-lg bg-[#171C31] px-2.5 py-1 text-center shadow-md">
                  <p className="text-[9px] text-white/75">{chart.highlightLabel}</p>
                  <p className="text-[11px] font-bold text-white">
                    {chart.highlightValue}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
