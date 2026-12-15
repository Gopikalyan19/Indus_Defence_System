"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { Option } from "@/lib/prompts";
import { CheckIcon, ChevronDownIcon } from "./icons";

type OptionSelectProps = {
  label: string;
  options: Option[];
  value: Option;
  onChange: (option: Option) => void;
};

export function OptionSelect({ label, options, value, onChange }: OptionSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointer);
    return () => document.removeEventListener("pointerdown", handlePointer);
  }, [open]);

  const openList = () => {
    setActiveIndex(Math.max(options.findIndex((option) => option.id === value.id), 0));
    setOpen(true);
  };

  const choose = (index: number) => {
    onChange(options[index]);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((index) => (index >= last ? 0 : index + 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((index) => (index <= 0 ? last : index - 1));
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(last);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(activeIndex);
        break;
      case "Escape":
        event.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={`${label}: ${value.label}`}
        aria-activedescendant={open ? `${listboxId}-${options[activeIndex].id}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleKeyDown}
        className="focus-ring flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-caption font-medium text-ink-body transition-colors duration-150 hover:bg-chip-active"
      >
        <span className="hidden text-ink-muted sm:inline">{label}</span>
        <span>{value.label}</span>
        <ChevronDownIcon
          width={13}
          height={13}
          className={`text-ink-muted transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute bottom-full left-0 z-30 mb-2 w-[min(16rem,calc(100vw-2rem))] animate-fade-up rounded-xl border border-line bg-canvas p-1 shadow-menu"
        >
          {options.map((option, index) => {
            const selected = value.id === option.id;
            return (
              <li
                key={option.id}
                id={`${listboxId}-${option.id}`}
                role="option"
                aria-selected={selected}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => choose(index)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 ${
                  index === activeIndex ? "bg-chip-hover" : ""
                }`}
              >
                <span>
                  <span className="block text-ui font-medium text-ink">{option.label}</span>
                  <span className="block text-2xs text-ink-muted">{option.description}</span>
                </span>
                {selected && <CheckIcon width={14} height={14} className="shrink-0 text-ink" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
