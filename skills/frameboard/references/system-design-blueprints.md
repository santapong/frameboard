# Frameboard v0.6 · System Design Blueprints & Visual Sub-Canvas Lens

Use this ICM reference when starting a system architecture board or reviewing a node's internal diagram. Deep trade-off math and ADRs stay inside Astrolab (`astrolab-architecture`); Frameboard owns live visual blueprints, `lint_board` guards, and Visual PR proposals.

## 8 Pre-Validated Blueprints (`100%` Depth · `0` Warnings)

Call `search_catalog(section="blueprints", query="...")` before creating, then call `create_board_from_blueprint(blueprintKey="...")` (or open `/docs?section=playbook` in the UI).

| # | `blueprintKey` | Category | Primary Astrolab ICM Refs | Mandatory Guards |
| --- | --- | --- | --- | --- |
| 01 | `sys-techstack` | `architecture` | `04_boundaries`, `09_views` | Boring-tech rubric, runtime lockfile, exit path |
| 02 | `sys-full-architecture` | `architecture` | `master`, `01_request`, `08_overload` | 2-frame C4 link (`targetFrameId`), SRE Error Budget, Control vs Data plane |
| 03 | `sys-cache-design` | `infrastructure` | `01_request`, `05_replication` | TTL + jitter, singleflight/mutex, null/Bloom guard, LRU `maxmemory` |
| 04 | `sys-api-design` | `infrastructure` | `02_retry`, `08_overload` | Idempotency-Key, cursor pagination, error envelope, breaker/bulkhead |
| 05 | `sys-load-balancer` | `infrastructure` | `01_request`, `08_overload` | L4 vs L7, P2C/Least-Conn, active/passive health, graceful drain |
| 06 | `sys-database-design` | `infrastructure` | `05_replication`, `06_quorums` | PgBouncer pooling, B-Tree order, lag-aware replica, Expand/Contract, PITR |
| 07 | `sys-ai-method` | `ai-packages` | `04_boundaries`, `02_retry` | Workflows before Agents, Control Plane approval gate, coarse MCP, golden evals |
| 08 | `sys-internal-package` | `ai-packages` | `04_boundaries`, `09_views` | 3-tier boundary (`Adapters/MCP -> Skills -> Core`), acyclic CI graph, single writer |

## Domain Lint Recommendations (Non-Blocking · `engineering` Lens)

Triggered only when `body.length >= 24` (never duplicates `THIN_TECHNICAL_DETAIL`, never penalizes `depthScore`):

- `CACHE_MISSING_GUARD`: Cache/Redis node missing TTL, jitter, eviction (`LRU`/`LFU`/`maxmemory`), stampede, or invalidation note.
- `DB_MISSING_POOL_OR_BACKUP`: Non-cache `uml.database` missing pooling, index, migration, or backup/PITR note.
- `AI_AGENT_MISSING_GUARDRAIL`: AI/LLM/Autonomous Agent service missing guardrail, step/budget cap, sandbox, eval, or human approval boundary.

## Hybrid Option C · In-Place Visual Sub-Canvas Lens

- Keep `targetFrameId` pointing to a dedicated Detail Frame (`Frame 01..N`) as the single source of truth.
- Clicking `▸ Inside (N)` on a linked UML/Card node expands a live interactive **Visual Sub-Canvas Lens** over softly dimmed Frame 00 — **zero sibling layout shift, zero JSON mutation**.
- Clicking any internal node inside the Lens opens its spec strip inline; **`Edit Full Frame ↗`** jumps into full editing (`Alt+←` returns).
- Nodes without a linked Detail Frame render a visual numbered module grid from `insideItems` plus 1-click **`Create Visual Detail Frame`**.
- Occupied `+` quick-branch handles automatically shift perpendicular to edge corridors so they never cover incoming/outgoing edge labels.
