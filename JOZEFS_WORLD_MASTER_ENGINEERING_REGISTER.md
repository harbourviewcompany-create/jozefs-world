# Jozef's World 22.0 — master forensic engineering register

2026-12-17 | Exact baseline d14a2edbc60b8d2993fa79ca1762ae5d7b300f8b | Production HOLD

This is the 22.0 audit supplement to MASTER_ENGINEERING_REGISTER.md (historical IDs retained). Latest directive supersedes any legacy-compatibility waiver: preserve historical saves. No production or family data changes authorized by this candidate. Evidence: untruncated main Git tree (487 entries), six open PRs, selected source inspection, Actions results and native logs. Not a complete semantic or playability audit.

| ID | Priority | Finding / evidence / source | Correction and acceptance | Status |
|---|---|---|---|---|
| JW22-001 | P0 | family-backup.js KEYS omitted current local v4; validGrid only 180x72/31, while src/block-world-engine-source.js lines 9, 169-185, 904-911 use 280x110, IDs through 62, v4 local and IndexedDB. Reproduce by exporting actual-dimension synthetic snapshot or local v4 alone. User can lose current world from transfer or export is rejected. | Add explicit v4 key, current geometry validation, historical mirror compatibility, exact raw local round trip and invalid-dimension/tile rejection; preserve old keys, exclude secure journal/pairing. Run exact-head family backup QA and actual browser export/restore with disposable fixture. | Candidate implemented; CI and browser acceptance pending |
| JW22-002 | P0 | Versus WebKit guest renderer terminated in 844x390 first-five-playing, cycle 2, run 49899998077 job 153783987095. Surviving WPE RSS 765840 kB, cgroup oom_kill 0; graphics/audio warnings not causal proof. Chromium passed. | Inspect renderer lifecycle and native diagnostics; controlled experiments; two full WebKit cycles all viewports without crash, then two physical iPhones. No gate weakening. | Confirmed failure; cause unresolved |
| JW22-003 | P0 | PR #17 records source-only Pages publication (old root, generated secure page/engine/SDK/marker missing). Main publication validation success 49899998009 does not establish live artifact; PR #17 head 95dd3d2e783e4b451b1c83f2af3ddb38b0e58a23 reported nonmergeable. | Reconcile PR against current main, independently verify publishing mode and exact live manifest, retain approval gates. | Prior incident evidence; current live site unverified |
| JW22-004 | P0 | PR #17 reports original hosted DB inactive and both free slots occupied; isolated PostgreSQL run 49867636895 passed on PR head only. | Recover authoritative historical database without overwrite or paid service; actual hosted schema/authorization, verified recovery and two-phone tests. | Reported blocker; hosted state not independently rechecked |
| JW22-005 | P1 | docs/hq21/DESTINATIONS.json lists distinct Block, Frontier, Kingdom and shared world experiences, not one state; Last Line PR #8 open. | Establish one default playable journey and authoritative state, preserve legacy saves; audit rendered route and migration semantics. | Source-confirmed fragmentation; gameplay not independently exercised |
| JW22-006 | P0 | Frontier and Kingdom current local saves (jw-frontier-v1, jw-kingdom-v1), Frontier backup history absent from generic family allowlist; secure journal intentionally separate. | Audit exact format, size bounds, ownership, historical backup/export and schema-aware restoration before expanding allowlist. No raw credential transfer or blind merge. | Confirmed omission, further format review required |
| JW22-007 | P0 | docs/PHYSICAL_DEVICE_ACCEPTANCE.md NOT RUN; arena mobile run 49899998138 cancelled. | Complete exact-head CI then physical two-device acceptance with isolated test saves. | Not certified |

## Evidence links
- [Main](https://github.com/harbourviewcompany-create/jozefs-world/commit/d14a2edbc60b8d2993fa79ca1762ae5d7b300f8b)
- [Versus failure](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/49899998077/job/153783987095)
- [Prior isolated PostgreSQL candidate](https://github.com/harbourviewcompany-create/jozefs-world/actions/runs/49867636895)
- [Publication recovery PR](https://github.com/harbourviewcompany-create/jozefs-world/pull/17)
- [Historical register](MASTER_ENGINEERING_REGISTER.md)

## Limits and next objectives
No live gameplay, asset visual inspection, physical device, production DB, or independent hosted read performed in this pass. Current v4 local format is preserved byte-for-byte; IndexedDB is the engine's existing partial recovery mirror, not a complete cloud save. Historical 180x72 mirrors remain readable by backup tools; current engine geometry migration is a separate unresolved issue. Next: verify backup candidate CI, audit Frontier/Kingdom/export failure paths and restore integrity; reconcile release integration and isolate native renderer fault; then complete product vertical slice and rendered gameplay review. Do not mark release or full audit complete.
