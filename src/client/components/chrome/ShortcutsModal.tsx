import { Keyboard } from "lucide-react";

interface ShortcutsModalProps {
  onClose: () => void;
}

const GROUPS = [
  {
    title: "Navigation & View",
    items: [
      { keys: "Space + Drag", desc: "Temporary pan canvas" },
      { keys: "V / H", desc: "Select marquee / Hand pan mode" },
      { keys: "Ctrl / ⌘ + K", desc: "Search & jump to Thai/EN item" },
      { keys: "Alt + ←", desc: "Drill-down back to calling node/frame" },
      { keys: "Esc", desc: "Close open drawer, popover, or presentation" },
      { keys: "?", desc: "Toggle this shortcuts guide" },
    ],
  },
  {
    title: "Quick Authoring",
    items: [
      { keys: "F", desc: "Add a formal titled Frame" },
      { keys: "N", desc: "Add a Sticky Note (uses last tone)" },
      { keys: "Tab", desc: "Branch connected child node right" },
      { keys: "Enter", desc: "Add sibling node below (shares parent)" },
      { keys: "Alt + Drag", desc: "Quick-clone node while dragging" },
      { keys: "Double-click", desc: "Edit text inline (Thai IME safe)" },
      { keys: "Ctrl / ⌘ + D", desc: "Duplicate selected item(s) / Frame" },
      { keys: "Delete / Backspace", desc: "Delete selected (Frame detaches children)" },
    ],
  },
  {
    title: "History & Save",
    items: [
      { keys: "Ctrl / ⌘ + Z", desc: "Undo last edit" },
      { keys: "Ctrl / ⌘ + Shift + Z", desc: "Redo" },
      { keys: "Ctrl / ⌘ + S", desc: "Save board immediately" },
      { keys: "← / → (Present)", desc: "Previous / next Frame slide" },
    ],
  },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <div className="search-backdrop" onClick={onClose}>
      <div
        className="shortcuts-modal"
        onClick={(e) => e.stopPropagation()}
        data-testid="shortcuts-modal"
      >
        <div className="panel-header" style={{ padding: "12px 16px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Keyboard size={15} />
            Keyboard Shortcuts
          </span>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="shortcuts-grid">
          {GROUPS.map((g) => (
            <div key={g.title} className="shortcuts-group">
              <div className="prop-label">{g.title}</div>
              {g.items.map((item) => (
                <div key={item.keys} className="shortcut-row">
                  <span style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>
                    {item.desc}
                  </span>
                  <kbd className="kbd-chip">{item.keys}</kbd>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
