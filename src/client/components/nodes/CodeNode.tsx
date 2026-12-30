import { useState } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Check, Code2, Copy } from "lucide-react";
import type { CodeLanguage, CodeNode as CodeNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";

export interface CodeNodeRFData extends Record<string, unknown> {
  model: CodeNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<CodeNodeModel["data"]>) => void;
  onCompositionChange: (composing: boolean) => void;
}

const LANG_LABEL: Record<CodeLanguage, string> = {
  ts: "TS",
  js: "JS",
  py: "PY",
  go: "GO",
  rust: "RS",
  sql: "SQL",
  json: "JSON",
  yaml: "YAML",
  bash: "BASH",
  text: "TEXT",
};

export function CodeNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCompositionChange } =
    data as unknown as CodeNodeRFData;
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(model.data.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard denial silently.
    }
  };

  return (
    <div
      className={`fb-node-card fb-code-node ${selected ? "selected" : ""}`}
      data-testid={`code-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={240}
        minHeight={140}
        lineStyle={{ borderColor: "#38BDF8" }}
      />
      <div className="fb-code-header">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <Code2 size={13} color="#38BDF8" />
          <EditableText
            value={model.data.title}
            locked={effectiveLocked}
            style={{ fontSize: 12, fontWeight: 600, color: "#E2E8F0", padding: 0 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || model.data.title })}
            onCompositionChange={onCompositionChange}
          />
        </span>
        <span className="fb-code-lang">{LANG_LABEL[model.data.language] || "TEXT"}</span>
        <button
          type="button"
          className="mini-icon-btn nodrag nopan"
          onClick={() => void handleCopy()}
          title="Copy code"
          style={{ color: "#CBD5E1" }}
        >
          {copied ? <Check size={12} color="#34D399" /> : <Copy size={12} />}
        </button>
      </div>
      <textarea
        className="fb-code-area nodrag nopan nowheel"
        value={model.data.code}
        readOnly={effectiveLocked}
        placeholder="// Paste API payload, SQL schema, or command..."
        onChange={(e) => onUpdateNode(model.id, { code: e.target.value })}
        onCompositionStart={() => onCompositionChange(true)}
        onCompositionEnd={() => onCompositionChange(false)}
        onKeyDown={(e) => e.stopPropagation()}
        spellCheck={false}
      />
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
