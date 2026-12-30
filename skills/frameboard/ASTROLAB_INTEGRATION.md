# Astrolab External Skill Integration — `frameboard`

`frameboard` is an **external product skill**, NOT an Astrolab internal core skill.

Astrolab's core `.agents/skills/` directory holds its 8 general-purpose methodology and review skills (`astrolab`, `astrolab-workflow-ui`, `draveniq-theme`, `astrolab-marketing`, `astrolab-specification`, `astrolab-app-delivery`, `open-code-review-delegate`, `astrolab-security-review`). Tool-specific skills like `frameboard` stay owned by their upstream repository so Astrolab upgrades remain clean and conflict-free.

## Package Metadata

| Field | Value |
| --- | --- |
| Skill name | `frameboard` (matches directory name `skills/frameboard`) |
| Kind | External tool/MCP skill |
| Version | `0.4.0` |
| License | `MIT` (inherits repository root `LICENSE`) |
| Entry file | `skills/frameboard/SKILL.md` |
| References | `skills/frameboard/references/patch-recipes.md` |
| Required runtime | Running Frameboard HTTP server + `node dist-server/mcp/index.js` |
| Required env vars | `FRAMEBOARD_API_URL`, `FRAMEBOARD_MCP_ACTOR` |

## Boundaries & Overlapping Skills

- **Use `frameboard`** to read outlines, look up Cloud/Symbol/Arrow catalogs, dry-run validate patches, propose diagrams, or inspect `*.frameboard.json` files on Frameboard.
- **Optional read-only interop with `astrolab-architecture`:** For numbered `00..N` master maps (C4 overview + detail frames), Astrolab's `scripts/check_frame_map.py` can validate exported `*.frameboard.json` previews read-only (consecutive numbering, non-empty frames, zero overlaps, and optional `--outline` / `--proposal` version match) without modifying Frameboard or pulling `frameboard` into Astrolab core.
- **Keep formal specs in `astrolab-specification`**, **review-screen UX in `astrolab-workflow-ui`**, **Git diff checks in `open-code-review-delegate`**, **security audits in `astrolab-security-review`**, and **general comparison/decision diagrams without Frameboard MCP in Astrolab's Decision Whiteboard**.
- **Explicit exclusions:** Does not self-approve/reject proposals, delete boards, restore revisions, edit locked frames, bypass `DIRECT_PATCH_DISABLED`, or export `.drawio` XML.

## Installing as an External Skill (User-Approved Only)

Keep a clean copy (no symlinks inside the skill directory, so Astrolab's `preview_profile.py` can inspect regular files cleanly):

```bash
# Option A: Personal client discovery (adjust target to your agent's skills directory)
cp -R /path/to/frameboard/skills/frameboard ~/.agents/skills/frameboard

# Option B: Workspace-scoped registration inside a project checkout
cp -R /path/to/frameboard/skills/frameboard ./.agents/skills/frameboard
```

Do **not** copy `frameboard` into Astrolab's core release tree or edit Astrolab's core router directly; register it as an external entry alongside your personal skills and keep the upstream revision/commit pinned in your setup notes.

## Pre-Registration Checks

- Confirm `name: frameboard` matches lower-case directory `frameboard`.
- Confirm `SKILL.md` is well under Astrolab's 128 KiB per-entry limit and contains no symlinks.
- Confirm MCP smoke check returns the 15 allowed tools and excludes human-only actions (`apply_proposal`, `reject_proposal`, `delete_board`, `restore_revision`).
