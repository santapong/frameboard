import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight } from "lucide-react";

export type ContextMenuEntry =
  | { kind: "header"; label: string }
  | { kind: "separator" }
  | {
      kind: "swatches";
      label?: string;
      options: Array<{
        key: string;
        title: string;
        color: string;
        active?: boolean;
        onSelect: () => void;
      }>;
    }
  | {
      kind: "item";
      id: string;
      label: string;
      icon?: ReactNode;
      shortcut?: string;
      disabled?: boolean;
      danger?: boolean;
      checked?: boolean;
      onSelect?: () => void;
      submenu?: ContextMenuEntry[];
    };

interface ContextMenuProps {
  x: number;
  y: number;
  entries: ContextMenuEntry[];
  onClose: () => void;
}

function clampToViewport(
  rawX: number,
  rawY: number,
  width: number,
  height: number,
  margin = 10,
): { left: number; top: number } {
  const maxLeft = Math.max(margin, window.innerWidth - width - margin);
  const maxTop = Math.max(margin, window.innerHeight - height - margin);
  return {
    left: Math.min(Math.max(margin, rawX), maxLeft),
    top: Math.min(Math.max(margin, rawY), maxTop),
  };
}

function SubMenuPanel({
  anchorRect,
  entries,
  onClose,
}: {
  anchorRect: DOMRect;
  entries: ContextMenuEntry[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: anchorRect.right + 2,
    top: anchorRect.top - 4,
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    let left = anchorRect.right + 4;
    if (left + width > window.innerWidth - 10) {
      left = anchorRect.left - width - 4;
    }
    const clampedTop = Math.min(
      Math.max(10, anchorRect.top - 4),
      Math.max(10, window.innerHeight - height - 10),
    );
    setPos({ left: Math.max(10, left), top: clampedTop });
  }, [anchorRect]);

  return createPortal(
    <div
      ref={ref}
      className="ctx-menu ctx-submenu"
      style={{ left: pos.left, top: pos.top }}
      role="menu"
      data-ctx-menu="submenu"
      data-testid="context-submenu"
      onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <MenuEntryList entries={entries} onClose={onClose} />
    </div>,
    document.body,
  );
}

function MenuEntryList({
  entries,
  onClose,
  autoFocusFirst = false,
}: {
  entries: ContextMenuEntry[];
  onClose: () => void;
  autoFocusFirst?: boolean;
}) {
  const [openSub, setOpenSub] = useState<{
    id: string;
    rect: DOMRect;
    entries: ContextMenuEntry[];
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoFocusFirst) return;
    const first = containerRef.current?.querySelector<HTMLButtonElement>(
      "button.ctx-item:not([disabled])",
    );
    first?.focus({ preventScroll: true });
  }, [autoFocusFirst]);

  const moveFocus = (delta: 1 | -1) => {
    const buttons = Array.from(
      containerRef.current?.querySelectorAll<HTMLButtonElement>(
        ":scope > button.ctx-item:not([disabled])",
      ) ?? [],
    );
    if (buttons.length === 0) return;
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const nextIdx =
      idx === -1
        ? delta === 1
          ? 0
          : buttons.length - 1
        : (idx + delta + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={containerRef}
      className="ctx-list"
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          e.stopPropagation();
          moveFocus(1);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          moveFocus(-1);
        } else if (e.key === "ArrowLeft" && openSub) {
          e.preventDefault();
          e.stopPropagation();
          setOpenSub(null);
        }
      }}
    >
      {entries.map((entry, idx) => {
        if (entry.kind === "header") {
          return (
            <div key={`h-${idx}`} className="ctx-header">
              {entry.label}
            </div>
          );
        }
        if (entry.kind === "separator") {
          return <div key={`s-${idx}`} className="ctx-sep" role="separator" />;
        }
        if (entry.kind === "swatches") {
          return (
            <div key={`sw-${idx}`} className="ctx-swatches-wrap">
              {entry.label && <span className="ctx-swatch-label">{entry.label}</span>}
              <div className="ctx-swatches">
                {entry.options.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`ctx-swatch ${opt.active ? "active" : ""}`}
                    style={{ background: opt.color }}
                    title={opt.title}
                    aria-label={opt.title}
                    onClick={() => {
                      opt.onSelect();
                      onClose();
                    }}
                  />
                ))}
              </div>
            </div>
          );
        }

        const hasSub = Boolean(entry.submenu && entry.submenu.length > 0);
        const isSubOpen = openSub?.id === entry.id;

        return (
          <button
            key={entry.id}
            type="button"
            role="menuitem"
            className={`ctx-item ${entry.danger ? "danger" : ""} ${
              isSubOpen ? "sub-open" : ""
            }`}
            disabled={entry.disabled}
            onMouseEnter={(e) => {
              if (hasSub && !entry.disabled) {
                setOpenSub({
                  id: entry.id,
                  rect: e.currentTarget.getBoundingClientRect(),
                  entries: entry.submenu!,
                });
              } else {
                setOpenSub(null);
              }
            }}
            onKeyDown={(e) => {
              if (hasSub && !entry.disabled && e.key === "ArrowRight") {
                e.preventDefault();
                e.stopPropagation();
                setOpenSub({
                  id: entry.id,
                  rect: e.currentTarget.getBoundingClientRect(),
                  entries: entry.submenu!,
                });
              }
            }}
            onClick={() => {
              if (entry.disabled) return;
              if (hasSub) return;
              entry.onSelect?.();
              onClose();
            }}
            data-testid={`ctx-item-${entry.id}`}
          >
            <span className="ctx-item-icon">
              {entry.checked ? <Check size={13} /> : entry.icon}
            </span>
            <span className="ctx-item-label">{entry.label}</span>
            {entry.shortcut && <kbd className="ctx-kbd">{entry.shortcut}</kbd>}
            {hasSub && <ChevronRight size={13} className="ctx-chevron" />}
          </button>
        );
      })}
      {openSub && (
        <SubMenuPanel
          anchorRect={openSub.rect}
          entries={openSub.entries}
          onClose={onClose}
        />
      )}
    </div>
  );
}

export function ContextMenu({ x, y, entries, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>(() =>
    clampToViewport(x, y, 232, 300),
  );

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos(clampToViewport(x, y, width, height));
  }, [x, y, entries]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.("[data-ctx-menu]")) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.("[data-ctx-menu]")) onClose();
    };
    const onBlur = () => onClose();

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("wheel", onWheel, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("wheel", onWheel, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={menuRef}
      className="ctx-menu"
      style={{ left: pos.left, top: pos.top }}
      role="menu"
      data-ctx-menu="root"
      data-testid="context-menu"
      onContextMenu={(e) => e.preventDefault()}
    >
      <MenuEntryList entries={entries} onClose={onClose} autoFocusFirst />
    </div>,
    document.body,
  );
}
