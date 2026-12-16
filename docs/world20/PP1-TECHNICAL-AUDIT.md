# World 20.0 PP1 — source ownership and dependency evidence
Pinned recovery source: dfc9b9dd6b22d8e938232cda16b0d7a464c8c889. This work is read-only with respect to gameplay, hosted services and player records. It does not close PP-01 or PP-04.

## Static dependency trace
ENTRY-DEPENDENCIES.json contains 177 lexical references across 13 selected entrypoint files (140 tracked references, 6 build-generated references, 21 external references, 7 package references, 2 same-document references and 1 unresolved lexical match). The unresolved location.href is a JavaScript expression falsely detected by the broad CSS-url regex, not evidence of a missing asset. External navigation links and runtime dependencies are not equivalent; classify and validate in browser traces before removing anything. The scanner does not parse dynamic JS expressions, arbitrary runtime URLs, CSS imports or service-worker manifests. Source provenance and line references are included. Do not claim full dependency closure.

## Build authority (verified by reading pinned build scripts)
| Output | Authoritative input | Disposition |
|---|---|---|
| block-world-engine.js | src/block-world-settlement.js + src/block-world-craft-ops.js + src/block-world-engine-source.js | Generate; never hand-edit |
| block-world-art-engine.js | src/block-world-art-source.js | Generate; retain six historical gzip chunks |
| Archived 2D engine | 11 block-world-up-* chunks; build verifies pinned SHA256 | Historical integrity dependency; do not delete |
| arena-bundle.js | arena-systems, arena-experience, arena-renderer, arena | Generate |
| site-core.js | notes, app, extras | Generate |
| site-features.js | stadium, playmode, broadcast, album, sports, watch, locker, sports-stage, multisport, club-designer | Generate |
| site-foundation.css, site-experience.css | Ordered component CSS lists in build-site-css.cjs | Generate |
| jozefworld-shared.html | block-world.html stripped of classic scripts + secure scripts | Build output; identity/config must be ready before launch |
| Prime index and neon | prime/source.html, neon-source.html, prime/src, Vite build + stage-static | Retain old asset generation for cached clients; review pruning |
| secure-world-config.js and pinned Supabase UMD | release workflow stages runtime configuration and vendor asset | Generated/staged, not missing tracked source |

No generated outputs, archived inputs or legacy routes removed. Inspect actual published artifact and service worker network/cache behavior before migration.

## Confirmed backup coverage gap
The general family backup allowlist contains 35 keys. The named-key source scan confirms 8 domain rows outside the allowlist (7 distinct keys); Frontier's 2D and 3D share a key. The separate Frontier rolling archive is not a general portable family archive. Current Block World v4 and Kingdom also need dedicated recovery coverage review. The general backup includes older Block World records and native 3D; that does not prove restoration of newer data. Its separate IndexedDB path requires additional review. Auth and pairing metadata intentionally must not enter portable progress exports. This is a static coverage finding, not evidence that any personal data has been lost.
 
See SAVE-OWNERSHIP.json for exact sources and key names. Read no storage values, tokens, media or live databases. Next: construct synthetic fixtures for every schema, inventory actual authorized exports separately, validate raw archival and restoration before proposing cross-schema conversion. Never clear localStorage, use a fresh production world or synthesize historical progress as a migration fix.
 
## Asset provenance
The earlier tracked-file manifest shows a single standalone SVG media file, procedural engine artwork, compressed source archives and compiled Prime bundles. This is a preliminary classification, not a rights clearance. PeerJS and QR code license files are present; Phaser is declared by Prime package.json and Three.js is imported remotely in Frontier 3D. Inspect bundled dependency notices, exact lockfile versions, procedural artwork ownership and remote font/media terms before shipping a new asset pipeline. Do not assume a CDN import confers a right to redistribute third-party assets. No new third-party assets approved.

## Remaining PP1
Full authored-source traversal, dynamic import/worker/cache graph and published artifact evidence; asset license/content review; complete persistence schema ownership including remote history and IndexedDB; exact-head recovery reconciliation; and renderer evaluation. PP2 fixture specification is in RENDERER-EVALUATION.md. No engine selection, production changes or physical benchmark claimed.
