import { useEffect, useRef, useState } from "react";

interface EditableTextProps {
  value: string;
  placeholder?: string;
  multiline?: boolean;
  locked?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onCommit: (nextValue: string) => void;
  onCompositionChange?: (composing: boolean) => void;
  "data-testid"?: string;
}

/**
 * Thai + English IME-safe inline text editor for zoomed @xyflow/react nodes.
 * - Uses `nodrag nopan nowheel` when editing so canvas gestures never hijack typing.
 * - Guards keyboard shortcuts while IME composition is active (`compositionstart`/`end`).
 */
export function EditableText({
  value,
  placeholder = "Click to edit",
  multiline = false,
  locked = false,
  className = "",
  style,
  onCommit,
  onCompositionChange,
  "data-testid": testId,
}: EditableTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const isComposingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
    }
  }, [value, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      const len = inputRef.current.value.length;
      inputRef.current.setSelectionRange(len, len);
    }
  }, [editing]);

  useEffect(() => {
    return () => {
      if (isComposingRef.current) {
        isComposingRef.current = false;
        onCompositionChange?.(false);
      }
    };
  }, [onCompositionChange]);

  const commit = () => {
    setEditing(false);
    isComposingRef.current = false;
    onCompositionChange?.(false);
    const next = inputRef.current ? inputRef.current.value : draft;
    if (next !== value) {
      onCommit(next);
    }
  };

  const cancel = () => {
    setDraft(value);
    setEditing(false);
    isComposingRef.current = false;
    onCompositionChange?.(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Always stop propagation while editing so Backspace/Delete/Space never hit canvas.
    e.stopPropagation();
    if (isComposingRef.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (!multiline && e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (multiline && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      commit();
    }
  };

  const handleCompositionStart = () => {
    isComposingRef.current = true;
    onCompositionChange?.(true);
  };

  const handleCompositionEnd = (
    e: React.CompositionEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    isComposingRef.current = false;
    setDraft(e.currentTarget.value);
    onCompositionChange?.(false);
  };

  if (editing && !locked) {
    const commonProps = {
      value: draft,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => setDraft(e.target.value),
      onBlur: commit,
      onKeyDown: handleKeyDown,
      onCompositionStart: handleCompositionStart,
      onCompositionEnd: handleCompositionEnd,
      onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
      onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
      onWheel: (e: React.WheelEvent) => e.stopPropagation(),
      placeholder,
      "data-testid": testId,
      style,
    };

    return multiline ? (
      <textarea
        ref={(el) => {
          inputRef.current = el;
        }}
        className={`editable-textarea nodrag nopan nowheel ${className}`}
        {...commonProps}
      />
    ) : (
      <input
        ref={(el) => {
          inputRef.current = el;
        }}
        type="text"
        size={1}
        className={`editable-input nodrag nopan nowheel ${className}`}
        {...commonProps}
      />
    );
  }

  return (
    <div
      className={`editable-display ${className}`}
      style={style}
      data-testid={testId}
      onDoubleClick={(e) => {
        if (locked) return;
        e.stopPropagation();
        setDraft(value);
        setEditing(true);
      }}
      title={locked ? "Frame or node is locked" : "Double-click to edit"}
    >
      {value || (
        <span style={{ color: "var(--ink-muted)", fontWeight: 400 }}>
          {placeholder}
        </span>
      )}
    </div>
  );
}
