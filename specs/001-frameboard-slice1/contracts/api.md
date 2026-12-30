# REST API Contracts — Frameboard Slice 1

- **Base path:** `/api` (plus root `/healthz`)
- **Content type:** `application/json; charset=utf-8` (except export download headers)
- **Max request body:** `5 MiB` default (`413 PAYLOAD_TOO_LARGE` when exceeded)
- **Auth posture (Slice 1, locked Q2 2026-12-23):** No built-in app login in Slice 1; Docker Compose binds `127.0.0.1` by default for local use or placement behind a reverse proxy / Tailscale + OAuth proxy.

---

## `GET /healthz`
Returns container and SQLite readiness.

- **200 OK:**
  ```json
  { "status": "ok", "db": "ok", "schemaVersion": 1 }
  ```
- **503 Service Unavailable:** DB ping fails (`{ "status": "error", "db": "unavailable" }`).

---

## `GET /api/boards`
Lists non-deleted boards sorted by `updatedAt DESC`.

- **200 OK:**
  ```json
  {
    "boards": [
      {
        "id": "b_01...",
        "title": "System Architecture v1",
        "schemaVersion": 1,
        "version": 4,
        "frameCount": 3,
        "nodeCount": 18,
        "updatedAt": "2026-12-23T15:30:00.000Z"
      }
    ]
  }
  ```

---

## `POST /api/boards`
Creates a new blank board.

- **Request:**
  ```json
  { "title": "Sprint 14 Architecture" }
  ```
- **201 Created:**
  ```json
  {
    "id": "b_01...",
    "version": 1,
    "schemaVersion": 1,
    "createdAt": "2026-12-23T15:30:00.000Z",
    "updatedAt": "2026-12-23T15:30:00.000Z",
    "document": { "...": "valid BoardDocument" }
  }
  ```
- **400 Bad Request:** Missing/empty/overlong `title`.

---

## `GET /api/boards/:id`
Loads one board for viewing/editing.

- **200 OK:**
  ```json
  {
    "id": "b_01...",
    "version": 4,
    "schemaVersion": 1,
    "createdAt": "2026-12-23T15:30:00.000Z",
    "updatedAt": "2026-12-23T15:35:12.000Z",
    "document": { "...": "valid BoardDocument" }
  }
  ```
- **404 Not Found:** Unknown or soft-deleted `id`.

---

## `PUT /api/boards/:id`
Saves a full `BoardDocument` with optimistic concurrency control.

- **Request:**
  ```json
  {
    "expectedVersion": 4,
    "document": { "...": "valid BoardDocument" }
  }
  ```
- **200 OK:**
  ```json
  { "id": "b_01...", "version": 5, "updatedAt": "2026-12-23T15:40:00.000Z" }
  ```
- **409 Conflict** *(stale save — DB row untouched!)*:
  ```json
  {
    "error": "VERSION_CONFLICT",
    "message": "Board was modified by another session. Reload or save your copy.",
    "serverVersion": 6,
    "serverUpdatedAt": "2026-12-23T15:39:42.000Z"
  }
  ```
- **400 Bad Request:** Invalid payload, duplicate node/edge ID, dangling `parentId`/`source`/`target`, non-finite geometry, or nested frame depth > 1.
- **422 Unprocessable Entity:** `document.schemaVersion !== 1`.
- **404 Not Found:** Unknown or soft-deleted `id`.
- **413 Payload Too Large:** Body > `5 MiB`.

---

## `DELETE /api/boards/:id`
Soft-deletes a board by setting `deleted_at` (recoverable via SQLite if triggered accidentally).

- **200 OK:** `{ "id": "b_01...", "deleted": true }`
- **404 Not Found:** Unknown or already deleted `id`.

---

## `GET /api/boards/:id/export.json`
Downloads the canonical `BoardDocument` JSON file (`Content-Disposition: attachment; filename="<slug>.frameboard.json"`).

- **200 OK:** Raw `BoardDocument` JSON.
- **404 Not Found:** Unknown or deleted `id`.

---

## `POST /api/boards/import`
Validates an uploaded `BoardDocument` and imports it as a **new** board (always mints a fresh `id` and starts at `version: 1`; never overwrites an existing board).

- **Request:**
  ```json
  {
    "titleOverride": "Imported Architecture",
    "document": { "...": "BoardDocument JSON" }
  }
  ```
- **201 Created:** Same envelope as `POST /api/boards`.
- **400 Bad Request:** Malformed JSON or broken graph invariants (duplicate IDs, dangling edges/parents, invalid node `kind`, non-finite numbers).
- **422 Unprocessable Entity:** Unsupported `schemaVersion`.
- **413 Payload Too Large:** Body > `5 MiB`.

---

## Optional Reserved Contract (Locked Q3 Fallback — Only If Client Export Fails `T020`)

### `POST /api/export/frame` *(not built in Slice 1 unless client export fails Thai/SVG visual gate)*
Renders a single frame using headless Chromium inside an **opt-in Docker Compose profile** (`export-chromium`, disabled by default on RAM-constrained ARM64 Pi) and returns `image/png` or `application/pdf`.
