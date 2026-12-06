"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const [coords, setCoords] = useState<{
    top: number;
    left?: number;
    right?: number;
    openUpward: boolean;
  }>({ top: 0, openUpward: false });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const selected = options.find((o) => o.value === value) ?? options[0];

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (options.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        const curIdx = Math.max(
          0,
          options.findIndex((o) => o.value === value)
        );
        setHighlightedIndex(curIdx);
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        const curIdx = Math.max(
          0,
          options.findIndex((o) => o.value === value)
        );
        setHighlightedIndex(curIdx);
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
      }
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const chosen = options[highlightedIndex];
      if (chosen) {
        onChange(chosen.value);
        setOpen(false);
      }
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > spaceBelow;
    const top = openUpward ? rect.top - 6 : rect.bottom + 6;

    if (align === "right") {
      setCoords({
        top,
        right: Math.max(8, window.innerWidth - rect.right),
        openUpward,
      });
    } else {
      setCoords({
        top,
        left: Math.max(8, rect.left),
        openUpward,
      });
    }
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScrollOrResize = () => updatePosition();

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, updatePosition]);

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          const curIdx = Math.max(
            0,
            options.findIndex((o) => o.value === value)
          );
          setHighlightedIndex(curIdx);
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className="inline-flex h-9 items-center justify-between gap-2 rounded-xl border border-[#EAECF0] bg-white px-3 text-[12px] font-semibold text-[#172033] shadow-2xs transition-colors hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
      >
        <span>{selected?.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#667085] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.ul
                ref={menuRef}
                role="listbox"
                initial={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.98 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.98 }
                }
                transition={{ duration: 0.14 }}
                style={{
                  position: "fixed",
                  top: coords.openUpward ? undefined : coords.top,
                  bottom: coords.openUpward
                    ? window.innerHeight - coords.top
                    : undefined,
                  left: coords.left,
                  right: coords.right,
                  zIndex: 9999,
                }}
                className="max-h-64 min-w-[180px] overflow-y-auto rounded-xl border border-[#EAECF0] bg-white p-1.5 shadow-[0_16px_40px_rgba(23,32,51,0.18)] dark:border-slate-700 dark:bg-slate-900"
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <li key={`${opt.value}-${idx}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#EFF6FF] font-semibold text-[#3478F6] dark:bg-indigo-950/60 dark:text-indigo-300"
                            : isHighlighted
                            ? "bg-[#F7F8FA] font-medium text-[#172033] dark:bg-slate-800 dark:text-white"
                            : "font-medium text-[#172033] hover:bg-[#F7F8FA] dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <Check
                            className="h-3.5 w-3.5 text-[#3478F6] dark:text-indigo-400"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
                {onCreateNew && (
                  <li className="mt-1 border-t border-[#EAECF0] pt-1 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onCreateNew();
                      }}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-[#3478F6] hover:bg-[#EFF6FF] dark:text-indigo-400 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {createLabel}
                    </button>
                  </li>
                )}
              </motion.ul>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
