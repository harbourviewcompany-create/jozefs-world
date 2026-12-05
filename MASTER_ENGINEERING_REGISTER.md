# Jozef's World master engineering register

Last updated: 2026-12-05. Canonical engineering control record for [draft recovery PR #10](https://github.com/harbourviewcompany-create/jozefs-world/pull/10). Supplemented by the Gameplay Improvement Page. Preserve existing player saves, two-player private access with no visible account registration, independent solo play, and explicit approval before production deployment, merge, migration or paid infrastructure. No production modifications authorized.

## Release state

HOLD. Recovery code candidate prior to this documentation commit: 3df003d1a69180f6cf0f0e96dc05a192250fb2fb. Base: ea1d3ee346ff2ceed41f520545a83a5661815711. No hosted secure-world cutover; no physical two-iPhone acceptance. CI results are valid only for the exact commit tested. Earlier successes do not certify a later SHA.

## Prioritized engineering work

| ID | Priority | Scope | Current state | Evidence and next acceptance gate |
|---|---|---|---|---|
| JW-006 | P0 | Publish and HQ parity | Implemented; earlier tests passed | Exact-head publishing preflight, deployment approval and rollback |
| JW-007 | P0 | HQ navigation | Tested on earlier candidates | Exact-head HQ/visual regression |
| JW-008 | P0 | Recovery and backup integrity | Partial implementation | Local backup UI and regression passed earlier; validate cloud historical restore and migration |
| JW-009 | P0 | Private device authorization | Verified against real disposable Supabase | Auth, enrollment, private-channel and role authorization passed; production cutover, device replacement and revocation remain unverified |
| JW-010 | P0 | Concurrent saves and reconciliation | Partially implemented and tested | Revision CAS, idempotency, strict validation, conservative three-way merge; coupled concurrent changes need operation-level replay and UI conflict resolution |
| JW-011 | P0 | Auto-join and multiplayer handoff | Partial integration verified | Private socket integration, chunk reassembly and session/lease contracts passed. Real two-browser game-engine gate added; physical iPhones and production migration pending |
| JW-012 | P0 | Unified progression | Initial construction ledger verified | Three immutable family-scoped awards require saved construction geometry; actual local RPC verification passed. Full gameplay event provenance, legacy migration and broader cross-game catalog remain |
| JW-013 | P1 | iPhone performance | Emulation target reached on a prior candidate | All four tested viewports passed 30 FPS p95 target on a219a4b; intermittent WebKit crash seen on fb3f63d; require repeatable exact-head and physical-device endurance |
| JW-014 | P1 | Exploration, crafting, construction | Site-bound building loop tested | Cabin, bridge and tower guides validate precise geometry, wrong materials, realm identity and snapshot persistence; manual two-device experience, exploration and deeper construction economy remain |
| JW-015 | P2 | Living civilization | Partial / unverified | Frontier simulation modules exist; audit actual economy/NPC/building integration, persistent state and playable progression |
| JW-016 | P2 | Sports and Last Line | Partial / unverified | Earlier Versus/Arena tests do not establish professional match completeness; require gameplay-specific acceptance |
| JW-017 | P2 | Visuals and animation | Partial | Enhanced art compiled, source maintainable, adaptive rendering; visual QA, asset pipeline and actual device benchmarks |
| JW-018 | P0 | Release certification | Not started | Exact-head CI, local-stack service tests, migration/rollback, physical two-phone test, explicit production approval |

## Current engineering evidence

- [Corrected identity SQL workflow](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47561519416) passed on c0dd69c.
- [World reconciliation suite](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47561646384) passed on c1cdc17.
- [Progression and hardened snapshot validation workflow](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47561824423) passed on 45ae295. It uses synthetic PostgreSQL and mocked clients, not actual hosted services.
- [Prior deterministic co-op and browser workflow](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47560431459) passed on cc90937.
- [Latest completed benchmark failure inspected](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47561824451) on 45ae295: deterministic smoke passed; WebKit p95 exceeded 100 ms. Chromium 390x844 measured 47.2 median FPS, 320x568 measured 60.2 median FPS. Target >=30 FPS sustained; emulation does not certify actual iPhones.
- [Full disposable local service test](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47561981704) started on f170959; pending outcome. No hosted project link or paid infrastructure.
- Cached art source and diagnostic benchmark candidate cd06914 submitted; exact-head verification pending.

## Dependency and implementation rules

1. Stabilize exact-head CI and obtain real local Auth/PostgREST/Realtime evidence. Fix test failures, never bypass them.
2. Complete secured snapshot/relay transport and conflict resolution, including version migration and rollback with synthetic fixtures. Do not switch production until separately approved.
3. Connect progression ledger to game completion events; use operation identity for inventory and reward replay. Preserve all local, legacy and cloud backups.
4. Expand exploration and construction into complete gameplay loops, then civilization, sports, presentation and integration. Establish actual acceptance scenarios and measured device performance for each.
5. Require release approval only after all P0 gates, recovery drills and physical iPhone acceptance.

## Outstanding risks and decisions

- One-time private invite + anonymous Auth is a candidate design preserving no visible sign-in. A physical device replacement/revocation path and secure token provisioning still need end-to-end testing.
- Two-sided durable snapshot changes intentionally remain conflicts; automatic merging of arbitrary inventory and terrain would risk duplication or loss.
- Progression reward catalog currently includes three existing construction challenges only. Client-reported completion is not server-verified gameplay proof.
- No local Docker or Supabase CLI available in the chat runtime. Local service integration is delegated to a disposable runner and must be checked before certifying.
- No claim that the 2D and 3D worlds, sports, video chat or entire HQ are complete or superior to commercial games.
- Archive and audit every candidate by exact SHA. Do not repeat completed investigations. Update this file with new evidence and the Gameplay Improvement Page with release and playtest status.

### Local integration result
Run 47561981704 successfully started and destroyed the real disposable stack, applied all three isolated schemas, and passed actual anonymous authentication, enrollment/access denial, transactional saves and shared rewards. The Realtime stage timed out on a broadcast reply. Added required Phoenix join_ref and more granular positive/negative diagnostic logging; exact retry pending. Do not classify Realtime as verified.

## Continuous integration execution — 2026-12-05

- **fb3f63d baseline:** eight of ten exact-head workflows passed. Deterministic Block World smoke passed; actual local Realtime negative test failed on the denied publish timeout; benchmark failed on a WebKit crash despite medians of 38.5 and 52.6 FPS. [Baseline local](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47562384857), [baseline benchmark](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47562384845).
- **a219a4b:** [actual full local service integration PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47565403674), with outsider subscription denial, authorized delivery, forbidden role non-delivery and same-socket authorized positive control. No acknowledgement alone is not proof of authorization. [Block World browser workflow PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47565403719); Chromium median 59.9 FPS both sizes; WebKit 40.0 and 55.6 median FPS, p95 equivalent 31.3 and 43.5 FPS. All four measured viewports met the 30 FPS frame-time target. No physical device claim.
- **d86ee0f:** [construction and browser smoke workflow PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47565599838). Actual engine now stores project descriptors in snapshots, validates structure at an anchored site instead of world-wide material counts, and renders missing-piece guides. Previous count-based challenge is superseded, not silently migrated; old local key remains untouched.
- **d5336ab:** [chunk relay contract PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47565704176), including UTF-8 byte limits, SHA-256 verification, out-of-order assembly, duplicate handling, expiry and inflight limits.
- **b894a47:** [isolated PostgreSQL PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47565830512) and [actual local service PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47565830589) for server validation of saved construction geometry before award. This proves snapshot geometry, not full authoritative provenance of every building action.
- **c40f8d1:** [session/transport contract PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47566059353), [real local service PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47566059349), [gameplay/browser PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47566059322). Secure-only opt-in co-op guards prevent public PeerJS creation; no production HTML opts in. Session controller holds progress on lease conflict, including in-memory recovery when storage fails.
- **f7d702e:** [isolated lease-release and client contract PASS](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47566207451). Explicit authenticated release only after successful save; another device cannot release an active owner's lease.
- **3df003d:** new [real two-browser game-engine gate](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/47566330245) in progress. Uses existing Playwright dependency and test-only local protocol client, actual game markup/engine, candidate secure session/relay, real disposable Auth/PostgREST/Realtime; requires both players place blocks, persistence, graceful handoff and no legacy network requests. Not a production SDK or physical iPhone test. Keep candidate isolated until verified.

### Open P0 follow-through

1. Diagnose real two-browser gate until passing; then exercise actual pinned Supabase SDK, browser reload/suspension, both join orders and network interruptions. No production SDK or configuration change authorized.
2. Preserve newer in-memory changes that occur during an interrupted pending save across reloads, with an additional durable draft and conservative conflict hold; current controller has in-memory hold but no separate persisted draft. Add operation-level replay for concurrent durable changes. Avoid loading remote on unresolved local state.
3. Verify private-only tenant configuration, revocation of cached channel authorization, safe token provisioning/device replacement, history restore, migration and rollback rehearsal. Existing legacy production room has not been cut over.
4. Continue interconnected gameplay after stable secure session wiring; expand construction and exploration with actual survival economy, procedural missions and persistent NPC/settlement simulation. Verify full cross-game progression before advanced sports/graphics.
