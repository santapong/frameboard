import { useCallback, useEffect, useState } from "react";
import { Copy, GitBranch, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";

type TabKey = "github" | "tokens" | "audit";

interface IntegrationsModalProps {
  boardId: string;
  boardTitle: string;
  boardVersion: number;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

interface GitHubState {
  encryptionKeyConfigured: boolean;
  link: {
    repo: string;
    baseBranch: string;
    filePath: string;
    autoPr: boolean;
    hasToken: boolean;
    updatedAt: string;
  } | null;
  jobs: Array<{
    id: string;
    branch: string;
    commit_sha: string | null;
    pr_url: string | null;
    status: string;
    error: string | null;
    created_at: string;
  }>;
}

interface TokenRow {
  id: string;
  label: string;
  actor: string;
  scope: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

interface AuditEntry {
  id: string;
  event: string;
  actor: string | null;
  boardId: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
}

export function IntegrationsModal({
  boardId,
  boardTitle,
  boardVersion,
  onNotify,
  onClose,
}: IntegrationsModalProps) {
  const [tab, setTab] = useState<TabKey>("github");
  const [gh, setGh] = useState<GitHubState | null>(null);
  const [repo, setRepo] = useState("");
  const [baseBranch, setBaseBranch] = useState("main");
  const [filePath, setFilePath] = useState("");
  const [autoPr, setAutoPr] = useState(true);
  const [ghToken, setGhToken] = useState("");
  const [clearToken, setClearToken] = useState(false);
  const [busy, setBusy] = useState(false);

  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [tokLabel, setTokLabel] = useState("Codex MCP Bot");
  const [tokActor, setTokActor] = useState("codex");
  const [revealedToken, setRevealedToken] = useState<string | null>(null);

  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const loadGitHub = useCallback(async () => {
    const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/github`);
    if (!res.ok) return;
    const data = (await res.json()) as GitHubState;
    setGh(data);
    if (data.link) {
      setRepo(data.link.repo);
      setBaseBranch(data.link.baseBranch);
      setFilePath(data.link.filePath);
      setAutoPr(data.link.autoPr);
    }
    setClearToken(false);
  }, [boardId]);

  const loadTokens = useCallback(async () => {
    const res = await fetch("/api/tokens");
    if (!res.ok) return;
    const data = (await res.json()) as { tokens: TokenRow[] };
    setTokens(data.tokens ?? []);
  }, []);

  const loadAudit = useCallback(async () => {
    const res = await fetch("/api/audit?limit=50");
    if (!res.ok) return;
    const data = (await res.json()) as { entries: AuditEntry[] };
    setAudit(data.entries ?? []);
  }, []);

  useEffect(() => {
    if (tab === "github") void loadGitHub();
    if (tab === "tokens") void loadTokens();
    if (tab === "audit") void loadAudit();
  }, [loadAudit, loadGitHub, loadTokens, tab]);

  const saveGitHubLink = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/github`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          repo,
          baseBranch,
          filePath,
          autoPr,
          ...(ghToken.trim() ? { token: ghToken.trim() } : clearToken ? { clearToken: true } : {}),
        }),
      });
      const body = (await res.json()) as { message?: string; warning?: string | null };
      if (!res.ok) throw new Error(body.message || "Could not save GitHub link.");
      setGhToken("");
      setClearToken(false);
      onNotify(
        body.warning ||
          (clearToken ? "GitHub link saved (saved token cleared)" : "GitHub link saved (token encrypted)"),
      );
      await loadGitHub();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const triggerSync = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/github/sync`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: `ui_${boardId}_v${boardVersion}_${gh?.link?.baseBranch || "main"}`,
          commitMessage: `chore(frameboard): sync ${boardTitle} (v${boardVersion})`,
        }),
      });
      const body = (await res.json()) as {
        message?: string;
        result?: { branch: string; prUrl: string | null };
      };
      if (!res.ok) throw new Error(body.message || "Sync failed.");
      onNotify(
        body.result?.prUrl
          ? `Pushed ${body.result.branch} & opened PR`
          : `Pushed ${body.result?.branch ?? "branch"}`,
      );
      await loadGitHub();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const mintToken = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: tokLabel,
          actor: tokActor,
          scopes: ["read", "propose", "presence"],
        }),
      });
      const body = (await res.json()) as { message?: string; token?: string };
      if (!res.ok) throw new Error(body.message || "Token creation failed.");
      setRevealedToken(body.token ?? null);
      await loadTokens();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const revokeToken = async (id: string) => {
    const res = await fetch(`/api/tokens/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      onNotify("Token revoked");
      await loadTokens();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="integrations-modal">
      <div
        className="modal-card"
        style={{ width: 540, maxWidth: "calc(100vw - 24px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>Sync, Access &amp; Audit</span>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab ${tab === "github" ? "active" : ""}`}
            onClick={() => { setTab("github"); setErr(null); }}
            data-testid="tab-github"
          >
            <GitBranch size={13} /> GitHub Sync
          </button>
          <button
            type="button"
            className={`modal-tab ${tab === "tokens" ? "active" : ""}`}
            onClick={() => { setTab("tokens"); setErr(null); }}
            data-testid="tab-tokens"
          >
            <KeyRound size={13} /> Agent Tokens
          </button>
          <button
            type="button"
            className={`modal-tab ${tab === "audit" ? "active" : ""}`}
            onClick={() => { setTab("audit"); setErr(null); }}
            data-testid="tab-audit"
          >
            <ShieldCheck size={13} /> Audit Log
          </button>
        </div>

        {err && <div className="conflict-banner" style={{ margin: "8px 0" }}>{err}</div>}

        {tab === "github" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="drawer-hint">
              Connect a public or private GitHub repo via Octokit Git Data API (no local clone needed). Tokens are encrypted with AES-256-GCM at rest.
            </div>
            <label className="prop-group">
              <span className="prop-label">Repository (owner/repo)</span>
              <input className="text-input" placeholder="acme/architecture-boards" value={repo} onChange={(e) => setRepo(e.target.value)} />
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <label className="prop-group" style={{ flex: 1 }}>
                <span className="prop-label">Base Branch</span>
                <input className="text-input" value={baseBranch} onChange={(e) => setBaseBranch(e.target.value)} />
              </label>
              <label className="prop-group" style={{ flex: 2 }}>
                <span className="prop-label">File Path (optional)</span>
                <input className="text-input" placeholder="boards/system.frameboard.json" value={filePath} onChange={(e) => setFilePath(e.target.value)} />
              </label>
            </div>
            <label className="prop-group">
              <span className="prop-label">
                Fine-grained GitHub Token {gh?.link?.hasToken ? "(saved — leave blank to keep)" : "(Contents + PR read/write)"}
              </span>
              <input className="text-input" type="password" placeholder="github_pat_..." value={ghToken} onChange={(e) => { setGhToken(e.target.value); if (e.target.value.trim()) setClearToken(false); }} />
            </label>
            {gh?.link?.hasToken && !ghToken.trim() && (
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--ink-secondary)" }}>
                <input
                  type="checkbox"
                  checked={clearToken}
                  onChange={(e) => setClearToken(e.target.checked)}
                  data-testid="clear-gh-token-checkbox"
                />
                Clear saved token (fall back to server env <code>GITHUB_SYNC_TOKEN</code>)
              </label>
            )}
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
              <input type="checkbox" checked={autoPr} onChange={(e) => setAutoPr(e.target.checked)} />
              Auto-create feature branch &amp; open Pull Request (recommended)
            </label>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-sm" disabled={busy || !repo.trim()} onClick={() => void saveGitHubLink()}>
                Save Link
              </button>
              <button type="button" className="btn btn-sm btn-primary" disabled={busy || !gh?.link} onClick={() => void triggerSync()}>
                Push v{boardVersion} to GitHub
              </button>
            </div>
            {gh && !gh.encryptionKeyConfigured && (
              <div
                style={{
                  fontSize: 11.5,
                  color: "#92400E",
                  background: "#FEF3C7",
                  border: "1px solid #F59E0B",
                  borderRadius: 6,
                  padding: "6px 8px",
                }}
              >
                Warning: <code>FRAMEBOARD_ENCRYPTION_KEY</code> is not set. Saved GitHub tokens use an ephemeral key and will be unreadable after server restart.
              </div>
            )}
            {gh && gh.jobs.length > 0 && (
              <div style={{ maxHeight: 130, overflowY: "auto", borderTop: "1px solid var(--border-subtle)", paddingTop: 8 }}>
                <div className="prop-label" style={{ marginBottom: 4 }}>Recent Sync Jobs</div>
                {gh.jobs.map((j) => (
                  <div key={j.id} style={{ fontSize: 11.5, display: "flex", justifyContent: "space-between", gap: 8, padding: "3px 0" }}>
                    <span>
                      <strong>{j.status}</strong> · <code>{j.branch}</code>
                      {j.error ? ` — ${j.error.slice(0, 60)}` : ""}
                    </span>
                    {j.pr_url && j.pr_url.startsWith("https://github.com/") && (
                      <a href={j.pr_url} target="_blank" rel="noopener noreferrer" style={{ color: "#2563EB" }}>
                        PR ↗
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "tokens" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="drawer-hint">
              Mint scoped <code>fb_pat_...</code> tokens for MCP / Browser agents (<code>read, propose, presence</code> only — never human-only apply/delete/config).
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input className="text-input" placeholder="Label" value={tokLabel} onChange={(e) => setTokLabel(e.target.value)} style={{ flex: 2 }} />
              <input className="text-input" placeholder="actor" value={tokActor} onChange={(e) => setTokActor(e.target.value)} style={{ flex: 1 }} />
              <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => void mintToken()} data-testid="mint-token-btn">
                Create
              </button>
            </div>
            {revealedToken && (
              <div className="token-reveal-box" data-testid="revealed-token-box">
                <div style={{ fontSize: 11, fontWeight: 700 }}>Copy now — shown once only:</div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
                  <code style={{ fontSize: 11, wordBreak: "break-all", flex: 1 }}>{revealedToken}</code>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(revealedToken);
                      onNotify("Copied agent token");
                    }}
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
              </div>
            )}
            <div style={{ maxHeight: 200, overflowY: "auto" }}>
              {tokens.length === 0 ? (
                <div className="drawer-empty">No agent tokens yet.</div>
              ) : (
                tokens.map((t) => (
                  <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border-subtle)", opacity: t.revoked_at ? 0.5 : 1 }}>
                    <div style={{ fontSize: 12 }}>
                      <strong>{t.label}</strong> (<code>{t.actor}</code>) · <code>{t.prefix}…</code>
                      <div style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
                        {t.scope}{t.revoked_at ? " · REVOKED" : ""}
                      </div>
                    </div>
                    {!t.revoked_at && (
                      <button type="button" className="btn btn-danger btn-icon" title="Revoke token" onClick={() => void revokeToken(t.id)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === "audit" && (
          <div style={{ maxHeight: 300, overflowY: "auto" }}>
            {audit.length === 0 ? (
              <div className="drawer-empty">No audit events recorded yet.</div>
            ) : (
              audit.map((a) => (
                <div key={a.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 11.5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong>{a.event}</strong>
                    <span style={{ color: "var(--ink-muted)" }}>{new Date(a.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <div style={{ color: "var(--ink-secondary)" }}>
                    actor: <code>{a.actor || "system"}</code>{a.boardId ? ` · board: ${a.boardId}` : ""}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
