# Security Policy

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report suspected vulnerabilities privately via **GitHub Security Advisories** (**Security → Report a vulnerability** on this repository) with:

- Affected version / commit SHA
- Reproduction steps or minimal proof of concept
- Potential impact (confidentiality, integrity, availability)

We aim to acknowledge reports within 72 hours and coordinate a fix before public disclosure.

## Built-In Security Model & Defaults

Frameboard is designed as a **single-owner / trusted-team self-hosted workspace**:

| Boundary | Default | Notes |
| --- | --- | --- |
| Network bind & Auth mode | `HOST=127.0.0.1`, `FRAMEBOARD_AUTH_MODE=local` | Default local mode trusts loopback workspace access. Set `FRAMEBOARD_AUTH_MODE=oauth` for fail-closed session/token enforcement, and keep behind a VPN, reverse proxy, or Tailscale before exposing beyond loopback. |
| Scoped agent tokens | `fb_pat_...` (`read, propose, presence`) | Only SHA-256 hashes are stored in SQLite; raw tokens are revealed once. Agent tokens cannot apply/reject proposals, delete boards, restore revisions, manage tokens, or configure GitHub sync. |
| GitHub sync secrets | AES-256-GCM encrypted at rest | Set `FRAMEBOARD_ENCRYPTION_KEY` in production so stored tokens survive restarts; `clearToken: true` removes stored tokens and falls back to `GITHUB_SYNC_TOKEN`. `baseBranch` and `filePath` reject `..` traversal. |
| Media uploads (`/api/media`) | Magic-byte validated, `<= 1.5 MB` | Only GIF, PNG, JPEG, and WebP bytes matching declared MIME type are accepted (SVG/HTML blocked). Responses include `x-content-type-options: nosniff` and use `private` cache headers in `oauth` mode. |
| Direct AI patch API | Disabled (`403 DIRECT_PATCH_DISABLED`) | `POST /api/boards/:id/patches` is opt-in only via `FRAMEBOARD_ALLOW_DIRECT_PATCH=1`. |
| MCP server boundary | HTTP-only, 16 bounded tools | `frameboard-mcp` never touches SQLite directly and excludes `apply_proposal`, `reject_proposal`, `delete_board`, and `restore_revision`. |
| Interactive HTML (`html.widget`) | Strict iframe sandbox + CSP | Renders inside `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with injected CSP `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data:;` (blocks `allow-same-origin`, parent DOM, cookies, API calls, navigation, popups, and forms). |
| Storyboard video URLs (`animation.shot`) | `isSafeVideoSrc` allowlist | Accepts only `https://` or loopback `http://127.0.0.1` / `http://localhost` URLs for `videoSrc` (blocks `javascript:`, `data:`, `blob:`, `file:`, and non-loopback `http://`). |
| Actor attribution | `FRAMEBOARD_MCP_ACTOR` or `FRAMEBOARD_TOKEN` | MCP write tools require an explicit actor env var (or token-bound actor); `x-frameboard-actor` is capped at 80 chars. |
| Markdown rendering | `SafeMarkdown` allowlist | Strips raw HTML, blocks `javascript:` / `vbscript:` / `data:` links (including nested parens), and renders external links safely. |
| Request validation | Zod + body size cap | Rejects malformed payloads (`400`), unsupported `schemaVersion` (`422`), stale writes (`409`), and oversized bodies (`413`). |
| Read-only share links | `?view=readonly` (UI mode) | Note: `?view=readonly` is a **client UI presentation lock** (hides editing rails, undo/redo, restore, branch create/merge, and workshop mutations), not server-side authorization. Use `FRAMEBOARD_AUTH_MODE=oauth` or an authenticating proxy for untrusted viewers. |
