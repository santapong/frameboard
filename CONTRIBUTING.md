# Contributing to Frameboard

Thanks for contributing to **Frameboard** — a self-hosted, MIT-licensed formal canvas workspace for technical architecture, product specs, workshops, and AI-assisted reviews.

## Prerequisites

- **Node.js 24.x** (uses built-in `node:sqlite` — zero native addons; `>=22.13.0` minimum)
- **npm 10+**
- **git**

> **Linux note:** If your workspace sits on a `noexec` filesystem (e.g., certain external NTFS/`fuseblk` mounts), clone or run `npm ci` on an executable filesystem (`ext4`, `apfs`, etc.).

## Local Development

```bash
npm ci
npm run typecheck
npm test
npm run build
```

Run the API server and Vite dev server in separate terminals:

```bash
# Terminal 1 — API server (binds 127.0.0.1:8787 by default)
HOST=127.0.0.1 PORT=8787 DB_PATH=./data/dev.db npm run dev:server

# Terminal 2 — Vite client
npm run dev:client
```

## Architecture Guardrails

Before submitting a change, keep these invariants intact (see [`.specify/memory/constitution.md`](.specify/memory/constitution.md)):

1. **MIT-clean dependencies:** Prefer MIT / ISC / BSD / Apache-2.0 / OFL-1.1 packages. Do not introduce GPL/AGPL or commercial-gated canvas SDKs.
2. **Coordinate integrity:** 1-level Frame containment only (`board → frame → component`). Child positions are relative to their parent Frame.
3. **Locked Frames:** Locked Frames block edits, deletes, moves, reparenting, tidying, and AI patches.
4. **Thai & English IME safety:** Wrap inline editors in `EditableText` (`nodrag nopan nowheel` + `compositionstart`/`compositionend` guards).
5. **Security & AI boundary:** Keep `frameboard-mcp` HTTP-only with human-in-the-loop proposal approval. Never bypass `SafeMarkdown` URL sanitization or expose `POST /api/boards/:id/patches` without the explicit env flag.
6. **Tests first:** Add unit or integration tests under `tests/` (`node:test` + `node:assert/strict`) for behavior changes.

## Pull Request Workflow

1. Create a feature branch from `main` (e.g., `feat/frame-shortcuts` or `fix/svg-clip-path`).
2. Keep changes focused and document any schema changes (`schemaVersion` migration + golden test).
3. Run:
   ```bash
   npm run typecheck && npm test && npm run build
   ```
4. Commit with a concise message and open a Pull Request using the PR template.
5. Note any manual visual QA performed (especially for canvas rendering, Thai diacritics, or SVG/PNG export).

## Reporting Issues

Use the Bug Report or Feature Request issue templates. For security vulnerabilities, see [`SECURITY.md`](SECURITY.md) instead of opening a public issue.
