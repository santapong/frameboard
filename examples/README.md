# Example Boards (`*.frameboard.json`)

Mirroring the Astrolab design-folder convention (`big-bang/*.drawio` + `README.md`), keep every checked-in Frameboard file in canonical `*.frameboard.json` format right alongside a `README.md` index.

| Board | Contents |
| --- | --- |
| [Auth Service Architecture](auth-service.frameboard.json) | 1 frame, 3 UML nodes (`actor`, `gateway`, `sqlite`), 2 orthogonal connectors |
| [BookFlow Full-Stack Web Architecture](saas-web-architecture.frameboard.json) | 3 frames, 32 nodes (Cloudflare/GCP/K8s Service Groups with internal chips, upgraded brand logos, ADR callout, code contract, checklist, timeline, cost table), 20 semantic connectors |
| [Frameboard v0.4 Software Architecture (6A)](frameboard-software-arch.frameboard.json) | 3 frames: Core Platform (OAuth/Better Auth, SSE PresenceHub, Octokit GitHub Sync, media_blobs), CI/CD & Log Management (GitHub Actions, Trivy/CodeQL, Pino, Loki, Prometheus, Grafana), Transaction & Agent Flow |
| [Frameboard Business Idea Architecture (6B)](frameboard-business-arch.frameboard.json) | 2 frames: Open-Core Acquisition → Activation → Revenue → Retention Loop, User Journey & Billing Transaction Ledger (PromptPay/Stripe idempotency) |

Validate all boards and verify sibling `README.md` links:

```bash
npm run validate:boards
```
