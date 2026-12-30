# Frameboard Constitution

Project-wide engineering principles governing specifications, implementation, verification, and maintenance.

- **Version:** 1.0.0
- **Ratified:** 2026-12-23 (draft awaiting owner review before Phase 1 coding)
- **Scope:** `frameboard/` repository root

## Core Principles

### I. Own the Product Model, Reuse Low-Level Graph Math
Frameboard owns 100% of its document schema, frame UX, formal components, styling, persistence API, and Docker packaging. It delegates only pan/zoom, selection, `parentId` nesting primitives, minimap, and port-bound edge rendering to `@xyflow/react` (MIT). No copyleft, watermarked, or opaque fork dependencies may be added to the core canvas without an explicit owner ADR.

### II. Formal, Predictable Hierarchy Over Sketchiness
The default visual language is clean, formal, and legible (neutral light surface, subtle dot grid, crisp frame headers, restrained palette, offline-bundled `Inter` + `Noto Sans Thai`). Frames are first-class containers with deterministic parent-relative coordinates, explicit clipping rules, lock state, and intact cross-frame connectors.

### III. Versioned Schema & Zero Silent Data Loss
Every persisted board carries an integer `schemaVersion` and monotonic optimistic-lock `version`. Writes against a stale `version` MUST fail with `409 Conflict` rather than silently overwriting concurrent async edits. Malformed imports or unsupported schema versions MUST fail cleanly (`400`/`422`) without mutating stored data.

### IV. Thai + English Input & Visual Export Are First-Class Gates
IME composition (especially Thai combining marks and tone marks) inside zoomed DOM nodes (`50%`, `100%`, `150%`) and per-frame PNG/SVG/PDF exports are tested on real rendered output — never assumed working from TypeScript builds or HTTP `200` status codes.

### V. Vertical Slicing & YAGNI
Ship and verify **Slice 1** (Frames, Flowchart/UML + port connectors, Cards/Notes, async persistence + `409`, Thai IME, per-frame export, Docker) before implementing **Slice 2** (Checklists/Kanban, Table, Rich Doc) or **Slice 3** (Comments, Voting, Shared Timer). Do not introduce CRDTs, microservices, ORMs, auth SaaS, or speculative abstraction layers until a concrete requirement demands them.

### VI. Lightweight Self-Hosting & Resource Discipline
Slice 1 targets a single Docker service (API + static SPA + SQLite WAL volume) with ARM64 and x86_64 compatibility and bundled offline fonts. Heavyweight server dependencies (such as headless Chromium for PDF fallback) MUST stay optional and gated by a benchmark proving client-side export fails Thai/SVG fidelity, especially on RAM-constrained Raspberry Pi hosts.

### VII. Evidence Before Completion & Plain Git
Tests must cover both the happy path and the closest negative case (e.g., `409` stale write, locked-frame mutation, invalid import, reparent connector retention, Thai IME at zoom). Source inspection or passing unit tests alone never certify rendered export or Docker persistence. Use plain `git` (never `gh`), keep secrets/DB files/run artifacts out of version control, and verify target branch rules before committing.

## Governance
- Consequential changes to canvas engine, sync model (e.g., moving from async REST to CRDT), licensing, or database engine require a short Architecture Decision Record (ADR) in `docs/adr/` and owner approval.
- Spec, plan, and task artifacts stay aligned whenever requirements change.
