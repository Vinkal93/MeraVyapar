"use client";

import { useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarEventItem } from "@/lib/dashboard-service";
import { ChartCard } from "@/components/ui/stat-card";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function BusinessCalendar({
  year,
  month,
  events,
  onMonthChange,
}: {
  year: number;
  month: number;
  events: CalendarEventItem[];
  onMonthChange: (year: number, month: number) => void;
}) {
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells: Array<{ day: number; iso: string; inMonth: boolean }> = [];
  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const prevDate = new Date(year, month - 1, d);
    cells.push({
      day: d,
      iso: `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      inMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      iso: `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      inMonth: true,
    });
  }
  while (cells.length < 35) {
    const d = cells.length - (firstDayOfMonth + daysInMonth) + 1;
    const nextDate = new Date(year, month + 1, d);
    cells.push({
      day: d,
      iso: `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      inMonth: false,
    });
  }

  const eventMap = new Map<string, CalendarEventItem[]>();
  for (const ev of events) {
    const list = eventMap.get(ev.date) ?? [];
    list.push(ev);
    eventMap.set(ev.date, list);
  }

  const selectedEvents = eventMap.get(selectedDate) ?? [];
  const monthLabel = new Date(year, month, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1);
    onMonthChange(next.getFullYear(), next.getMonth());
  }

  return (
    <ChartCard
      title={monthLabel}
      icon={<CalendarIcon className="h-4 w-4 text-[#172033]" aria-hidden="true" />}
      action={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAECF0] text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033] cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAECF0] text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033] cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      }
      className="h-full"
    >
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1 text-[11px] font-semibold text-[#667085]">
            {w}
          </div>
        ))}
        {cells.map((cell) => {
          const isToday = cell.iso === todayIso;
          const isSelected = cell.iso === selectedDate;
          const hasEvents = eventMap.has(cell.iso);

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => setSelectedDate(cell.iso)}
              className={`relative mx-auto flex h-8 w-8 flex-col items-center justify-center rounded-full text-[12px] transition-colors cursor-pointer ${
                isToday
                  ? "bg-[#172033] font-bold text-white"
                  : isSelected
                    ? "bg-[#EFF6FF] font-semibold text-[#3478F6]"
                    : cell.inMonth
                      ? "font-medium text-[#172033] hover:bg-[#F7F8FA]"
                      : "text-[#98A2B3]"
              }`}
            >
              <span>{cell.day}</span>
              {hasEvents && (
                <span
                  className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                    isToday ? "bg-white" : "bg-[#3478F6]"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {selectedEvents.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t border-[#EAECF0] pt-2.5">
          {selectedEvents.slice(0, 2).map((ev) => (
            <div
              key={ev.id}
              className="flex items-center gap-2 rounded-lg bg-[#EFF6FF]/60 px-2.5 py-1.5 text-[11px] font-medium text-[#172033]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#3478F6] shrink-0" />
              <span className="truncate">{ev.title}</span>
            </div>
          ))}
        </div>
      )}
    </ChartCard>
  );
}
