# Requirements & Cross-Artifact Consistency Checklist — Slice 1

> **Verification method note:** Manual review performed 2026-12-23 because Astrolab's bundled Spec Kit CLI (`.astrolab-tools/spec-kit-1.4.5/bin/specify`) is not installed in this environment. No runtime or build checks have executed yet (no code exists).

## Specification Quality
- [x] Every user story (US1–US6) has observable Given/When/Then acceptance criteria.
- [x] Negative and boundary cases are explicit (locked frame, `409` stale write, `400` dangling/malformed graph, `422` bad `schemaVersion`, `413` oversized body, `404` missing board, IME shortcut hijack, zoom diacritic clipping).
- [x] Explicit non-goals exclude freehand drawing, CRDT/live cursors, retrospectives, Slice 2/3 widgets, image uploads, and enterprise auth.
- [x] PDLC validation gate defines riskiest assumptions, comparator, control case, and stop/pivot rule before Slice 2.
- [x] Ambiguous choices (`Q1`–`Q4`) were explicitly tracked and resolved by the owner on 2026-12-23 across all artifacts.

## Cross-Artifact Alignment
- [x] Node kinds in `data-model.md` (`frame`, `uml.service`, `uml.decision`, `uml.database`, `uml.actor`, `card`, `sticky`) match US1–US3 in `spec.md` and component modules in `plan.md` / `tasks.md`.
- [x] `schemaVersion: 1` and optimistic lock `version` / `expectedVersion` → `409 VERSION_CONFLICT` match across `constitution.md`, `spec.md`, `data-model.md`, `contracts/api.md`, `plan.md`, and `tasks.md` (`T006`–`T008`, `T018`, `T023`).
- [x] Visual-only export check (no relying on exit code or HTTP 200) is enforced in `constitution.md` Principle IV, `spec.md` SC-004, `plan.md` Section 3D, and `tasks.md` `T020`.
- [x] Offline font bundling (`Inter` + `Noto Sans Thai`) is enforced consistently across `spec.md` NFR-002, `plan.md`, `tasks.md` `T003` & `T023`.
- [x] **Closed gate (`T001`):** `Q1`–`Q4` resolved 2026-12-23 (detach children on frame delete; no built-in login / `127.0.0.1` bind; optional `export-chromium` Compose profile fallback; 1-level frame containment only).
- [ ] **Open gate:** Node.js SQLite driver (`node:sqlite` vs `better-sqlite3`) must be confirmed against pinned ARM64/x86_64 container image in `T002`.
- [ ] **Open gate:** Branch convention and `git init` confirmed in `T002` before any commit.
