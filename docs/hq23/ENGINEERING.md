# HQ23 — isolated mobile visual reconstruction
Baseline: d14a2edbc60b8d2993fa79ca1762ae5d7b300f8b. Candidate only; no production entrypoint, service worker, game save or multiplayer configuration modified.

## Reference / discrepancies
Approved mobile design has a dusk valley, J11 crest, scenic segmented ball, selected lime border, civilization card, six illustrated game tiles, bottom dock and video call. Candidate recreates hierarchy and colors with original deterministic vector scenes and textured native WebGL plates derived from World Core. It does NOT yet reproduce the reference's photoreal miniature relief, exact artwork, font, or football tessellation: existing plates are 12 pentagons. Production raster/mesh art and reference screenshot import remain required. The reference PNG is in the conversation, not yet in this Git tree. The artwork is newly authored scenic vector art, not actual game footage.

## Routes
Living Civilization is Frontier (existing 2D save); Frontier 3D and Block World 3D have separate saves. Shared route is build-generated via scripts/build-secure-world.cjs and requires hosted enrollment. The legacy index hash targets are verified in source; staged releases use classic.html, supported via a staged marker, not activated in this candidate. Last Line standalone and dedicated Pets & Crew entrypoints are not present on baseline; do not label another game as either. Use Football, Living Kingdom and Block Quest as honest provisional substitutions. Family video/album/hub use existing routes. Existing classic routes remain untouched.

## Release gates
Candidate branch only. Contract checks and browser evidence required; generated art is not a visual match certification. Add actual approved reference image to a private development/evidence location, compare matching viewport composition and record discrepancy metrics, and improve asset fidelity. Test actual hosted shared world, family video on two iPhones, long session Safari, game navigation/return and existing saves. Do not publish until certified. Rollback: discard candidate branch; no source entrypoint changes.
