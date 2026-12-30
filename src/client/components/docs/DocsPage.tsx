import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Frame,
  Layers,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  SYSTEM_DESIGN_BLUEPRINTS,
  type BlueprintCategory,
  type SystemDesignBlueprint,
} from "../../../shared/blueprints/index.js";
import type { BoardNode, ConnectorEdge } from "../../../shared/schema.js";
import { VisualSubCanvas } from "../chrome/VisualSubCanvas.js";
import {
  BLUEPRINT_CATEGORY_LABELS,
  DOC_SECTIONS,
  KEYBOARD_SHORTCUTS,
  MCP_TOOLS_TABLE,
} from "./docsData.js";

interface DocsPageProps {
  initialSection?: string;
  onBack: () => void;
  onOpenBoard: (id: string) => void;
}

interface BuiltPreview {
  bp: SystemDesignBlueprint;
  nodes: BoardNode[];
  edges: ConnectorEdge[];
  frameTitle: string;
}

/**
 * DravenIQ Catalog Hybrid Documentation & System Design Playbook (/docs):
 * - Preserves Frameboard's own crisp #FFFFFF / #F8FAFC / #2563EB identity & Frame mark.
 * - Borrows editorial rhythm from Glass Stage 1.0.0 guide.html (mono eyebrows, dl rows, .insight),
 *   Material Journal Clippings (prose paired directly beside live VisualSubCanvas diagrams),
 *   and Print Room File Review Panel (persistent left nav + right sticky trade-off inspector).
 */
export function DocsPage({ initialSection, onBack, onOpenBoard }: DocsPageProps) {
  const [activeSection, setActiveSection] = useState<string>(
    initialSection && DOC_SECTIONS.some((s) => s.id === initialSection)
      ? initialSection
      : "playbook",
  );
  const [category, setCategory] = useState<"all" | BlueprintCategory>("all");
  const [focusedBpKey, setFocusedBpKey] = useState<string>(SYSTEM_DESIGN_BLUEPRINTS[1].key);
  const [searchQuery, setSearchQuery] = useState("");
  const [creatingKey, setCreatingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const previews = useMemo<BuiltPreview[]>(() => {
    return SYSTEM_DESIGN_BLUEPRINTS.map((bp) => {
      const doc = bp.buildDocument(`docs_preview_${bp.key}`);
      const firstFrame = doc.nodes.find((n) => n.kind === "frame");
      const nodes = firstFrame
        ? doc.nodes.filter((n) => n.parentId === firstFrame.id)
        : doc.nodes.filter((n) => n.kind !== "frame");
      return {
        bp,
        nodes,
        edges: doc.edges,
        frameTitle: firstFrame?.data.title ?? bp.title,
      };
    });
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPreviews = useMemo(() => {
    return previews.filter(({ bp }) => {
      if (category !== "all" && bp.category !== category) return false;
      if (!normalizedQuery) return true;
      const hay = [
        bp.number,
        bp.key,
        bp.title,
        bp.titleTh,
        bp.category,
        bp.summary,
        ...bp.principles,
        ...bp.antiPatterns,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [category, normalizedQuery, previews]);

  const focusedBlueprint = useMemo(
    () =>
      SYSTEM_DESIGN_BLUEPRINTS.find((b) => b.key === focusedBpKey) ??
      SYSTEM_DESIGN_BLUEPRINTS[0],
    [focusedBpKey],
  );

  const activeSectionMeta = useMemo(
    () => DOC_SECTIONS.find((s) => s.id === activeSection) ?? DOC_SECTIONS[0],
    [activeSection],
  );

  const inspectorSubject =
    activeSection === "playbook" ? focusedBlueprint : activeSectionMeta;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && searchQuery) {
        setSearchQuery("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchQuery]);

  useEffect(() => {
    if (!initialSection) return;
    const el = document.getElementById(`docs-${initialSection}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  const jumpToSection = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(`docs-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const jumpToBlueprint = (key: string) => {
    setActiveSection("playbook");
    setFocusedBpKey(key);
    setCategory("all");
    requestAnimationFrame(() => {
      document
        .getElementById(`docs-bp-${key}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const handleCreateFromBlueprint = async (bpKey: string) => {
    setCreatingKey(bpKey);
    setError(null);
    try {
      const res = await fetch(`/api/templates/${encodeURIComponent(bpKey)}/import`, {
        method: "POST",
      });
      const body = (await res.json()) as { id?: string; message?: string };
      if (!res.ok || !body.id) {
        throw new Error(body.message || `Failed to create board (${res.status})`);
      }
      onOpenBoard(body.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create board from blueprint.");
    } finally {
      setCreatingKey(null);
    }
  };

  return (
    <div className="docs-shell" data-testid="docs-page">
      <header className="docs-topbar">
        <div className="docs-topbar-left">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onBack}
            data-testid="docs-back-btn"
          >
            <ArrowLeft size={15} />
            <span>Workspace</span>
          </button>
          <span className="docs-topbar-sep" aria-hidden="true" />
          <div className="docs-brand">
            <span className="docs-brand-icon">
              <Frame size={14} />
            </span>
            <span className="docs-brand-name">Frameboard</span>
            <span className="docs-brand-badge">Docs &amp; Playbook</span>
          </div>
        </div>

        <div className="docs-search-wrap">
          <Search size={14} className="docs-search-icon" />
          <input
            ref={searchRef}
            type="search"
            className="docs-search-input"
            placeholder="Search blueprints, cache, MCP, API… (/)"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (e.target.value.trim()) setActiveSection("playbook");
            }}
            data-testid="docs-search-input"
            aria-label="Search documentation and blueprints"
          />
          {searchQuery && (
            <button
              type="button"
              className="docs-search-clear"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="docs-topbar-right">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={creatingKey !== null}
            onClick={() => void handleCreateFromBlueprint("sys-full-architecture")}
            data-testid="docs-quick-create-btn"
          >
            <Sparkles size={13} />
            <span>
              {creatingKey === "sys-full-architecture"
                ? "Creating…"
                : "New Master Map"}
            </span>
          </button>
        </div>
      </header>

      {error && (
        <div className="docs-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="docs-layout">
        {/* Left Navigation Rail (Print Room) */}
        <aside className="docs-nav-rail" aria-label="Documentation chapters">
          <div className="docs-rail-eyebrow">
            <BookOpen size={12} /> Chapters
          </div>
          <nav className="docs-nav-list">
            {DOC_SECTIONS.map((sec) => (
              <div key={sec.id}>
                <button
                  type="button"
                  className={`docs-nav-item ${activeSection === sec.id ? "active" : ""}`}
                  onClick={() => jumpToSection(sec.id)}
                  data-testid={`docs-nav-${sec.id}`}
                >
                  <span className="docs-nav-num">{sec.number}</span>
                  <span>{sec.title}</span>
                </button>
                {sec.id === "playbook" && (
                  <div className="docs-subnav-list">
                    {SYSTEM_DESIGN_BLUEPRINTS.map((bp) => (
                      <button
                        key={bp.key}
                        type="button"
                        className={`docs-subnav-item ${activeSection === "playbook" && focusedBpKey === bp.key ? "active" : ""}`}
                        onClick={() => jumpToBlueprint(bp.key)}
                      >
                        <span className="docs-subnav-num">{bp.number}</span>
                        <span className="docs-subnav-title">{bp.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
        </aside>

        {/* Center Editorial Column (Glass Stage guide.html + Material Journal Clippings) */}
        <main className="docs-main">
          <section className="docs-hero">
            <div className="docs-eyebrow">FRAMEBOARD v0.8 · SYSTEM DESIGN &amp; WORKSPACE GUIDE</div>
            <h1 className="docs-h1">Formal diagrams paired with engineering judgment.</h1>
            <p className="docs-lead">
              คู่มือใช้งาน Frameboard และแม่แบบ System Design 8 ชุด — แสดงหลักการตัดสินใจคู่กับภาพไดอะแกรมจริง พร้อมปุ่มสร้างบอร์ด <code>100%</code> depth และเชื่อมต่อ <code>frameboard-mcp</code> กับ Astrolab ICM ได้ทันที
            </p>
            <div className="docs-hero-stats">
              <div><strong>8</strong><span>System Blueprints</span></div>
              <div><strong>16</strong><span>Bounded MCP Tools</span></div>
              <div><strong>106</strong><span>Cloud Service Keys</span></div>
              <div><strong>5</strong><span>Role Depth Lenses</span></div>
            </div>
          </section>

          {/* 01 / Quickstart */}
          <section
            id="docs-quickstart"
            className="docs-section"
            onMouseEnter={() => setActiveSection("quickstart")}
          >
            <div className="docs-eyebrow">{DOC_SECTIONS[0].eyebrow}</div>
            <h2>{DOC_SECTIONS[0].title}</h2>
            <p>{DOC_SECTIONS[0].summary}</p>
            <dl className="docs-dl">
              <div>
                <dt>Boards &amp; Frames</dt>
                <dd>Each board holds top-level Frames (<code>1-level containment</code> — never nest frames). Keep Frame 00 as the stable Master Map and link internals to Detail Frames.</dd>
              </div>
              <div>
                <dt>Portable File</dt>
                <dd>Export or import <code>*.frameboard.json</code> (<code>schemaVersion: 2</code>) with clean Git diffs, semantic 3-way branch merges, and offline validation.</dd>
              </div>
              <div>
                <dt>Visual PR Mode</dt>
                <dd>AI agents submit typed <code>PatchOperation[]</code> proposals — never mutating live boards directly. Humans inspect before/after diffs and approve or reject in the UI.</dd>
              </div>
            </dl>
            <p className="docs-insight">
              Frameboard keeps your own identity and workspace palette. Read-only links (<code>?view=readonly</code>) preserve Visual Lens inspection while hiding all edit/unlink actions.
            </p>
          </section>

          {/* 02 / C4 Visual Expand */}
          <section
            id="docs-c4-expand"
            className="docs-section"
            onMouseEnter={() => setActiveSection("c4-expand")}
          >
            <div className="docs-eyebrow">{DOC_SECTIONS[1].eyebrow}</div>
            <h2>{DOC_SECTIONS[1].title}</h2>
            <p>{DOC_SECTIONS[1].summary}</p>
            <dl className="docs-dl">
              <div>
                <dt>Expand Inside (Option C)</dt>
                <dd>Clicking <code>▸ Inside</code> opens a live interactive <strong>Visual Sub-Canvas Lens</strong> over softly dimmed Frame 00. Click any internal node to read its spec inline without leaving the overview.</dd>
              </div>
              <div>
                <dt>Edit Full Frame ↗</dt>
                <dd>When you want to rearrange or add internal components, click <strong>Edit Full Frame</strong> (or double-click). Press <code>Alt+←</code> or the breadcrumb pill to return to the parent frame.</dd>
              </div>
              <div>
                <dt>Zero Drift Guarantee</dt>
                <dd>Opening or closing the Visual Lens is pure UI state — sibling coordinates never shift, edges never collide, and <code>git diff</code> stays spotless.</dd>
              </div>
            </dl>
          </section>

          {/* 03 / System Design Playbook (Material Journal Clippings) */}
          <section
            id="docs-playbook"
            className="docs-section"
            onMouseEnter={() => setActiveSection("playbook")}
          >
            <div className="docs-eyebrow">{DOC_SECTIONS[2].eyebrow}</div>
            <div className="docs-section-head-row">
              <div>
                <h2>{DOC_SECTIONS[2].title}</h2>
                <p>คลิกการ์ดเพื่อเทียบ anti-patterns และ checklist ในแถบขวา หรือกด <strong>Create Board</strong> เพื่อเปิดบอร์ดจริงบน Canvas ทันที</p>
              </div>
              <div className="docs-filter-pills" role="group" aria-label="Filter blueprint category">
                {(["all", "architecture", "infrastructure", "ai-packages"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`docs-filter-pill ${category === cat ? "active" : ""}`}
                    onClick={() => setCategory(cat)}
                    data-testid={`docs-filter-${cat}`}
                  >
                    {BLUEPRINT_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            <div className="docs-clipping-list">
              {filteredPreviews.length === 0 ? (
                <div className="docs-empty">
                  No blueprints match “{searchQuery}”.{" "}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setSearchQuery("");
                      setCategory("all");
                    }}
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                filteredPreviews.map(({ bp, nodes, edges, frameTitle }) => {
                  const isFocused = focusedBpKey === bp.key;
                  return (
                    <article
                      key={bp.key}
                      id={`docs-bp-${bp.key}`}
                      className={`docs-clipping-card ${isFocused ? "focused" : ""}`}
                      onClick={() => {
                        setActiveSection("playbook");
                        setFocusedBpKey(bp.key);
                      }}
                      data-testid={`docs-bp-card-${bp.key}`}
                    >
                      <div className="docs-clipping-prose">
                        <div className="docs-clipping-meta">
                          <span className="docs-bp-num">{bp.number}</span>
                          <span className="docs-bp-cat">{bp.category}</span>
                          <span className="docs-bp-badge">{bp.badge}</span>
                        </div>
                        <h3>{bp.title}</h3>
                        <div className="docs-clipping-th">{bp.titleTh}</div>
                        <p className="docs-clipping-summary">{bp.summary}</p>
                        <ul className="docs-clipping-points">
                          {bp.principles.map((pt) => (
                            <li key={pt}>{pt}</li>
                          ))}
                        </ul>
                        <div className="docs-clipping-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={creatingKey !== null}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCreateFromBlueprint(bp.key);
                            }}
                            data-testid={`docs-create-bp-${bp.key}`}
                          >
                            {creatingKey === bp.key
                              ? "Creating Board…"
                              : "Create Board from Blueprint"}
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="docs-clipping-preview">
                        <div className="docs-preview-label">
                          <Layers size={11} />
                          <span>{frameTitle}</span>
                        </div>
                        <VisualSubCanvas
                          nodes={nodes}
                          edges={edges}
                          height={216}
                          testId={`docs-subcanvas-${bp.key}`}
                        />
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>

          {/* 04 / MCP */}
          <section
            id="docs-mcp"
            className="docs-section"
            onMouseEnter={() => setActiveSection("mcp")}
          >
            <div className="docs-eyebrow">{DOC_SECTIONS[3].eyebrow}</div>
            <h2>{DOC_SECTIONS[3].title}</h2>
            <p>{DOC_SECTIONS[3].summary}</p>
            <pre className="docs-code">
{`Recommended agent loop:
list_boards -> get_board_outline -> lint_board -> search_catalog(section="blueprints")
  -> create_board_from_blueprint(blueprintKey="sys-cache-design")  // optional starter
  -> dry_run_patch -> propose_patch (human approves in Visual PR Mode)`}
            </pre>
            <div className="docs-table-wrap">
              <table className="docs-table">
                <thead>
                  <tr>
                    <th>MCP Tool</th>
                    <th>Access</th>
                    <th>Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  {MCP_TOOLS_TABLE.map((row) => (
                    <tr key={row.tool}>
                      <td><code>{row.tool}</code></td>
                      <td>
                        <span className={`docs-access-pill is-${row.access}`}>
                          {row.access}
                        </span>
                      </td>
                      <td>{row.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 05 / Astrolab + Shortcuts */}
          <section
            id="docs-astrolab"
            className="docs-section"
            onMouseEnter={() => setActiveSection("astrolab")}
          >
            <div className="docs-eyebrow">{DOC_SECTIONS[4].eyebrow}</div>
            <h2>{DOC_SECTIONS[4].title}</h2>
            <p>{DOC_SECTIONS[4].summary}</p>
            <dl className="docs-dl">
              <div>
                <dt>Quorum / Retry Math</dt>
                <dd>Run <code>design_math.py quorum 5 3 3</code> from <code>astrolab-architecture</code> before locking replica counts or retry budgets.</dd>
              </div>
              <div>
                <dt>Master Map Checker</dt>
                <dd>Validate numbered multi-frame exports offline via <code>check_frame_map.py preview.frameboard.json --details N</code>.</dd>
              </div>
              <div>
                <dt>External Skill</dt>
                <dd>Share best practices via <code>skills/frameboard/SKILL.md</code> and <code>references/system-design-blueprints.md</code>.</dd>
              </div>
            </dl>
            <h3 style={{ marginTop: 24, marginBottom: 10 }}>Keyboard Shortcuts</h3>
            <div className="docs-kbd-grid">
              {KEYBOARD_SHORTCUTS.map((sc) => (
                <div key={sc.keys} className="docs-kbd-row">
                  <kbd>{sc.keys}</kbd>
                  <span>{sc.action}</span>
                </div>
              ))}
            </div>
          </section>

          {/* 06 / Astrolab Formal & Playable Box Styles */}
          <section
            id="docs-astrolab-boxes"
            className="docs-section"
            onMouseEnter={() => setActiveSection("astrolab-boxes")}
          >
            <div className="docs-eyebrow">{DOC_SECTIONS[5].eyebrow}</div>
            <h2>{DOC_SECTIONS[5].title}</h2>
            <p>{DOC_SECTIONS[5].summary}</p>
            <dl className="docs-dl">
              <div>
                <dt><code>adr.card</code></dt>
                <dd>Structured ADR matching Astrolab <code>adr-template.md</code> (status pill, Context, Decision, +/- Consequences, Alternatives, References, <code>.md</code> export, optional <code>targetFrameId</code>).</dd>
              </div>
              <div>
                <dt><code>evidence.card</code></dt>
                <dd>Decision Whiteboard gate separating <code>observed_fact</code>, <code>hypothesis</code>, <code>synthetic_example</code>, and <code>unknown</code> with numerator/denominator, reversing assumption, and Stop/Continue gate.</dd>
              </div>
              <div>
                <dt><code>er.entity</code> + ER Edges</dt>
                <dd>Typed table schema with <code>PK</code>/<code>FK</code>/<code>UQ</code>/<code>IDX</code> badges, SQL DDL export, and Crow&apos;s Foot edge presets (<code>er-1-to-n</code>, <code>er-m-to-n</code>).</dd>
              </div>
              <div>
                <dt><code>diagram.sequence</code></dt>
                <dd>Playable participant lifeline stepper with <code>correlationId</code>, timeout/error markers, step-by-step caption bar, and Mermaid <code>sequenceDiagram</code> export.</dd>
              </div>
              <div>
                <dt><code>diagram.state</code></dt>
                <dd>Interactive lifecycle state walker with clickable outgoing transition chips (guards &amp; recovery paths) and Mermaid <code>stateDiagram-v2</code> export.</dd>
              </div>
              <div>
                <dt><code>animation.shot</code></dt>
                <dd>Timed storyboard beat card with <code>durationSec</code>, muted-first video preview (<code>https://</code> or localhost) or beat timer, camera/action/SFX cues, and carry-over state.</dd>
              </div>
            </dl>
          </section>
        </main>

        {/* Right Sticky Rail (Print Room Trade-Off & Verification Inspector) */}
        <aside className="docs-inspector-rail" aria-label="Trade-offs and verification checklist">
          <div className="docs-inspector-card">
            <div className="docs-rail-eyebrow">
              <Compass size={12} />{" "}
              {activeSection === "playbook" ? `Blueprint ${focusedBlueprint.number}` : `Chapter ${activeSectionMeta.number}`}
            </div>
            <div className="docs-inspector-title">{inspectorSubject.title}</div>
            {"titleTh" in inspectorSubject && (
              <div className="docs-inspector-sub">{inspectorSubject.titleTh}</div>
            )}

            <div className="docs-inspector-block">
              <div className="docs-inspector-label is-warn">
                <AlertTriangle size={12} /> Watch-Out Anti-Patterns
              </div>
              <ul>
                {inspectorSubject.antiPatterns.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="docs-inspector-block">
              <div className="docs-inspector-label is-ok">
                <CheckCircle2 size={12} /> Must-Verify Checklist
              </div>
              <ul>
                {inspectorSubject.verifyChecklist.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="docs-inspector-block">
              <div className="docs-inspector-label">Astrolab ICM Refs</div>
              <div className="docs-ref-chips">
                {inspectorSubject.astrolabRefs.map((ref) => (
                  <code key={ref} className="docs-ref-chip">{ref}</code>
                ))}
              </div>
            </div>

            {activeSection === "playbook" && (
              <div className="docs-inspector-block">
                <div className="docs-inspector-label">MCP Snippet</div>
                <pre className="docs-mini-code">
{`create_board_from_blueprint({
  blueprintKey: "${focusedBlueprint.key}"
})`}
                </pre>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ width: "100%", justifyContent: "center", marginTop: 8 }}
                  disabled={creatingKey !== null}
                  onClick={() => void handleCreateFromBlueprint(focusedBlueprint.key)}
                >
                  Create {focusedBlueprint.number} Board <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
