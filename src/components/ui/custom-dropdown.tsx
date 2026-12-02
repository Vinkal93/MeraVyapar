"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
}

interface CustomDropdownProps<T extends string = string> {
  options: readonly DropdownOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  align?: "left" | "right";
  className?: string;
  onCreateNew?: () => void;
  createLabel?: string;
}

export function CustomDropdown<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = "Select option",
  align = "right",
  className = "",
  onCreateNew,
  createLabel = "+ Create New",
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 items-center justify-between gap-2 rounded-xl border border-[#EAECF0] bg-white px-3 text-[12px] font-semibold text-[#172033] shadow-2xs transition-colors hover:bg-[#F7F8FA] cursor-pointer"
      >
        <span>{selected?.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#667085] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={`absolute z-50 mt-1.5 max-h-60 min-w-[168px] overflow-y-auto rounded-xl border border-[#EAECF0] bg-white p-1.5 shadow-[0_12px_32px_rgba(23,32,51,0.12)] ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#EFF6FF] font-semibold text-[#3478F6]"
                        : "font-medium text-[#172033] hover:bg-[#F7F8FA]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-[#3478F6]" aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
            {onCreateNew && (
              <li className="mt-1 border-t border-[#EAECF0] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onCreateNew();
                  }}
                  className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-[#3478F6] hover:bg-[#EFF6FF] cursor-pointer"
                >
                  <span>{createLabel}</span>
                </button>
              </li>
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
