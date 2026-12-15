"use client";

import { useEffect, type ComponentType, type SVGProps } from "react";
import { useT } from "./I18n";
import { CheckIcon } from "./icons";

export type SlashItem = {
  key: string;
  label: string;
  description: string;
  command: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  active: boolean;
};

type SlashMenuProps = {
  id: string;
  items: SlashItem[];
  activeIndex: number;
  query: string;
  onHover: (index: number) => void;
  onSelect: (item: SlashItem) => void;
};

export function slashOptionId(menuId: string, key: string) {
  return `${menuId}-${key}`;
}

export function SlashMenu({ id, items, activeIndex, query, onHover, onSelect }: SlashMenuProps) {
  const t = useT();
  useEffect(() => {
    const active = items[activeIndex];
    if (active) document.getElementById(slashOptionId(id, active.key))?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, id, items]);

  return (
    <div className="absolute bottom-full left-0 z-30 mb-2 w-[17rem] animate-fade-up rounded-xl border border-line bg-canvas p-1 shadow-menu">
      {items.length ? (
        <ul id={id} role="listbox" aria-label={t.actions.heading} className="max-h-[min(18rem,50dvh)] overflow-y-auto overscroll-contain">
          {items.map((item, index) => {
            const ItemIcon = item.icon;
            return (
              <li
                key={item.key}
                id={slashOptionId(id, item.key)}
                role="option"
                aria-selected={index === activeIndex}
                title={item.description}
                onPointerEnter={() => onHover(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => onSelect(item)}
                className={`flex h-8 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-ui ${
                  index === activeIndex ? "bg-chip-hover text-ink" : "text-ink-body"
                }`}
              >
                <ItemIcon width={14} height={14} className="shrink-0 text-ink-muted" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.active ? (
                  <CheckIcon width={13} height={13} className="shrink-0 text-ink" aria-label={t.actions.current} />
                ) : (
                  <span className="shrink-0 font-mono text-2xs text-ink-muted">/{item.command}</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p id={id} className="px-2.5 py-1.5 text-caption text-ink-muted">
          {t.actions.noMatch} <span className="font-mono">/{query}</span>
        </p>
      )}
    </div>
  );
}
