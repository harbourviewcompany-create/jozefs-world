# Jozef's World master engineering register

Last updated: 2026-12-05. Canonical engineering control record for [draft recovery PR #10](https://github.com/harbourviewcompany-create/jozefs-world/pull/10). Supplemented by the Gameplay Improvement Page. Preserve existing player saves, two-player private access with no visible account registration, independent solo play, and explicit approval before production deployment, merge, migration or paid infrastructure. No production modifications authorized.

## Release state

HOLD. Recovery candidate prior to this documentation commit: cd0691439a8dfaaddf8eb9823a6b9ce1c578c048. Base: ea1d3ee346ff2ceed41f520545a83a5661815711. No hosted secure-world cutover; no physical two-iPhone acceptance. CI results are valid only for the exact commit tested. Earlier successes do not certify a later SHA.

## Prioritized engineering work

| ID | Priority | Scope | Current state | Evidence and next acceptance gate |
|---|---|---|---|---|
| JW-006 | P0 | Publish and HQ parity | Implemented; earlier tests passed | Exact-head publishing preflight, deployment approval and rollback |
| JW-007 | P0 | HQ navigation | Tested on earlier candidates | Exact-head HQ/visual regression |
| JW-008 | P0 | Recovery and backup integrity | Partial implementation | Local backup UI and regression passed earlier; validate cloud historical restore and migration |
| JW-009 | P0 | Private device authorization | Tested in isolated synthetic DB | Secure schema, identity RPC, role policies; actual local Supabase integration gate pending; legacy production access not yet changed |
| JW-010 | P0 | Concurrent saves and reconciliation | Partially implemented and tested | Revision CAS, idempotency, strict validation, conservative three-way merge; coupled concurrent changes need operation-level replay and UI conflict resolution |
| JW-011 | P0 | Auto-join and multiplayer handoff | Partially tested | Legacy simulated co-op passed; secure client and role policy tests passed; actual socket integration, chunking, host takeover and two-device validation pending |
| JW-012 | P0 | Unified progression | Initial ledger tested | Three construction achievements have immutable family-scoped awards; add server-verifiable completion, legacy migration, actual game wiring, broader catalog |
| JW-013 | P1 | iPhone performance | Partial optimization | Chromium emulation passed on earlier candidate; WebKit exceeded frame budget; cached scenery and single graphics-quality controller candidate pending verification |
| JW-014 | P1 | Exploration, crafting, construction | Partial | Existing 2D simulation passes startup, portal, building and save smoke; expand meaningful objectives and actual structure validation |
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
