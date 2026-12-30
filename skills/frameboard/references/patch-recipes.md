# Frameboard Patch Recipes

Copy-paste `PatchOperation[]` payloads for `dry_run_patch` and `propose_patch`.

## 1. GCP Architecture Frame (Auto-Tidied L→R)

Uses `cloudServiceKey` hydration and semantic `preset` connectors:

```json
[
  { "op": "addFrame", "ref": "f_auth", "title": "Auth & Billing Flow" },
  {
    "op": "addNode",
    "ref": "user",
    "parentRefOrId": "f_auth",
    "kind": "uml.actor",
    "data": { "title": "Customer", "subtitle": "Web / Mobile", "accentColor": "#475569" }
  },
  {
    "op": "addNode",
    "ref": "api",
    "parentRefOrId": "f_auth",
    "kind": "uml.service",
    "cloudServiceKey": "gcp:cloud-run",
    "data": { "title": "Auth API", "subtitle": "JWT + OIDC" }
  },
  {
    "op": "addNode",
    "ref": "db",
    "parentRefOrId": "f_auth",
    "kind": "uml.database",
    "cloudServiceKey": "gcp:cloud-sql",
    "data": { "title": "Users DB", "subtitle": "PostgreSQL 16" }
  },
  {
    "op": "addNode",
    "ref": "bus",
    "parentRefOrId": "f_auth",
    "kind": "uml.service",
    "cloudServiceKey": "gcp:pubsub",
    "data": { "title": "Billing Events" }
  },
  {
    "op": "connect",
    "sourceRefOrId": "user",
    "sourcePort": "right",
    "targetRefOrId": "api",
    "targetPort": "left",
    "preset": "rest-api",
    "label": "HTTPS"
  },
  {
    "op": "connect",
    "sourceRefOrId": "api",
    "sourcePort": "right",
    "targetRefOrId": "db",
    "targetPort": "left",
    "preset": "db-storage",
    "label": "SQL"
  },
  {
    "op": "connect",
    "sourceRefOrId": "api",
    "sourcePort": "bottom",
    "targetRefOrId": "bus",
    "targetPort": "left",
    "preset": "async-queue",
    "label": "user.created"
  },
  { "op": "tidyFrame", "frameRefOrId": "f_auth", "mode": "flow-lr" }
]
```

## 2. Split an Existing Connector (`insertNodeOnEdge`)

Inserts Redis cache between `API -> DB` while keeping the frame parent and arrow styling:

```json
[
  {
    "op": "insertNodeOnEdge",
    "edgeId": "e_existing_api_db",
    "ref": "cache",
    "kind": "uml.database",
    "cloudServiceKey": "gcp:memorystore",
    "data": { "title": "Session Cache" }
  }
]
```

## 3. Restyle, Relabel, or Reverse an Edge (`updateEdge`)

```json
[
  {
    "op": "updateEdge",
    "edgeId": "e_existing_123",
    "preset": "error-retry",
    "label": "DLQ retry",
    "animated": true,
    "reverse": false
  }
]
```

Pass `"label": null` to clear an existing label. Explicit style fields override `preset`.

## 4. Decision Callout + Checklist + Timeline

```json
[
  { "op": "addFrame", "ref": "f_plan", "title": "Release Decision" },
  {
    "op": "addNode",
    "ref": "adr",
    "parentRefOrId": "f_plan",
    "kind": "callout",
    "data": {
      "title": "ADR-004: Stay on @xyflow/react",
      "body": "MIT clean license; avoids X6 rewrite cost.",
      "tone": "note"
    }
  },
  {
    "op": "addNode",
    "ref": "gate",
    "parentRefOrId": "f_plan",
    "kind": "checklist",
    "data": {
      "title": "Release Gate",
      "items": [
        { "id": "i1", "text": "typecheck + unit + integration green", "done": true },
        { "id": "i2", "text": "Human reviews proposal in UI", "done": false }
      ]
    }
  },
  {
    "op": "addNode",
    "ref": "road",
    "parentRefOrId": "f_plan",
    "kind": "timeline",
    "data": {
      "title": "Rollout",
      "milestones": [
        { "id": "m1", "title": "Draft", "date": "Day 1", "status": "done" },
        { "id": "m2", "title": "Review", "date": "Day 2", "status": "active" }
      ]
    }
  },
  { "op": "tidyFrame", "frameRefOrId": "f_plan", "mode": "grid" }
]
```

## 5. Address Human Review Comments

1. Call `get_comments` (`onlyOpen: true`) to read unresolved threads and their `targetId`.
2. Call `get_board_outline` to confirm current `version` and make sure the owning frame is not locked.
3. Author targeted `updateNode` / `updateEdge` / `insertNodeOnEdge` ops.
4. Run `dry_run_patch`, then `propose_patch` citing the comment IDs in `summary`.

## 6. C4 Master Map (Frame 00 Overview -> Frame 01 Detail + Inside Chips)

Keep `Frame 00` self-contained at the system/container level and point overview nodes to consecutive `01..N` detail frames:

```json
[
  {
    "op": "addFrame",
    "ref": "f_00",
    "title": "00 · System Overview & Tech Stack",
    "description": "C4 L1/L2 overview: traces HTTPS ingress through Auth API to Postgres, with runtime stack versions and trust boundaries. Source: repo@main."
  },
  {
    "op": "addNode",
    "ref": "zone_core",
    "parentRefOrId": "f_00",
    "kind": "section",
    "data": {
      "label": "Core App Runtime",
      "provider": "gcp",
      "subtitle": "Cloud Run · Private VPC",
      "items": ["Auth Middleware", "Rate Limiter", "Audit Hook"]
    }
  },
  {
    "op": "addFrame",
    "ref": "f_01",
    "title": "01 · Access Control & Session Flow",
    "description": "C4 L3 detail for Auth API: token issuance, session store TTL, and revocation failure mode. Source: src/auth/**."
  },
  {
    "op": "addNode",
    "ref": "svc_auth_ov",
    "parentRefOrId": "f_00",
    "targetFrameRefOrId": "f_01",
    "kind": "uml.service",
    "cloudServiceKey": "gcp:cloud-run",
    "data": {
      "title": "Auth API",
      "subtitle": "JWT · Session",
      "insideItems": ["Token Verifier", "Session Store"],
      "body": "Endpoints: /api/auth/{login,refresh,logout}. Fails closed on expired cookie."
    }
  },
  {
    "op": "addNode",
    "ref": "svc_verify",
    "parentRefOrId": "f_01",
    "kind": "uml.service",
    "cloudServiceKey": "gcp:cloud-run",
    "data": {
      "title": "Token Verifier",
      "subtitle": "HS256 / JWKS",
      "body": "Validates signature, iss/aud, and revocation list; returns 401 without echoing token contents."
    }
  },
  {
    "op": "addNode",
    "ref": "db_sessions",
    "parentRefOrId": "f_01",
    "kind": "uml.database",
    "cloudServiceKey": "gcp:memorystore",
    "data": {
      "title": "Session Store",
      "subtitle": "Redis 7 · TTL 24h",
      "body": "Stores active session IDs and revoked JTI keys; evicts expired entries automatically."
    }
  },
  {
    "op": "connect",
    "sourceRefOrId": "svc_verify",
    "sourcePort": "right",
    "targetRefOrId": "db_sessions",
    "targetPort": "left",
    "preset": "db-storage",
    "label": "GET/DEL JTI · TLS"
  },
  {
    "op": "addNode",
    "ref": "adr_auth",
    "parentRefOrId": "f_01",
    "kind": "callout",
    "data": {
      "title": "ADR-01 · Fail-Closed Revocation",
      "tone": "warning",
      "body": "If Session Store is unreachable, protected routes return 503/401 instead of accepting unverified refresh tokens."
    }
  },
  { "op": "tidyFrame", "frameRefOrId": "f_01", "mode": "flow-lr" }
]
```
