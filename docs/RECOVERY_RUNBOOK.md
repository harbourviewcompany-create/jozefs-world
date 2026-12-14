# Recovery and release runbook — HOLD

Do not modify hosted settings, migrate, enroll real devices, restore production, publish or spend without separate approval. Preserve all historical saves and unrelated photos. Never commit secrets or snapshots.

## Audit
Generate SELECT-only metadata query with `node scripts/hosted-schema-contract.cjs`; review and execute through authorized read-only access. Export only returned check IDs, booleans and reasons. Check JSON array with `node scripts/hosted-schema-contract.cjs --check /private/path/results.json`. It compares seven final function definitions/privileges and two reward entries; body differences need review. Separately verify tenant private-only Realtime setting and full authorization. Database RLS is not tenant-setting evidence.

## Rehearsal and recovery
Compare migration ledger against ordered local integration. Rehearse reviewed missing additive validators in disposable PostgreSQL, with synthetic data. Test old/new saves, history, worker progression, awards, negative access, interrupted writes, and restoration preserving newer revisions. Verify actual backup availability and isolated restoration, counts/checksums and recovery time. Capture original definitions and grants privately. If upgrade fails halt cutover; prefer forward fix and never overwrite live data to test rollback. Rebuild a rollback artifact only after proving it can read the newest saved schema; never automatically revert database history.

## Publication
Main pushes validate only. After separate approval, dispatch Publish Jozef's World on main with approved_sha matching actual main SHA. Ten required exact-main-SHA workflows and operator environment variable JW_RELEASE_ATTESTATION (JSON sha and gates, each result PASS and nonempty reviewed evidence reference) are mandatory. Gates: hosted-schema-contract, private-realtime, device-authorization, backup-rollback, network-resilience, endurance, physical-two-iphone. No secrets in attestations. Verify protected environment reviewers and branch rules separately. Attestations alone do not prove actual testing. Record deployed SHA, build/SDK digests and compatibility, verify served release-sha.txt. Actual rollback and physical tests remain unexecuted.
