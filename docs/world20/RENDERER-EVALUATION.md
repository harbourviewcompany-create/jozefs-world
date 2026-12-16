# PP2 — controlled renderer evaluation protocol
Status: specification only. Run in isolated candidate, never live family data. No benchmark results exist for this matched workload yet.

## Candidate matrix
A Canvas2D secure Block World (baseline, authoritative simulation); B native WebGL1 voxel renderer; C Three.js Frontier; D Phaser sport-only. B/C/D currently have different simulation/state and must not be called equivalent simply by loading their existing games. First build adapters to render one immutable fixture, then validate the same commands, outputs and transitions. Do not compare different content or disable rendering to pass. If a candidate cannot represent a workload faithfully, record unsupported rather than fabricate a pass.

## Fixture HV-01
Fixed seed 72631; synthetic 48×48 logical terrain grid; 2 player avatars; 1 cabin, 1 workshop, 1 resident, 1 creek bridge, 1 pitch; 16 trees and 8 rocks in visible camera area; 1 animated water region; daylight only; no external media. Same logical coordinates, action timestamps, camera framing and readable interaction cues. A/B/C use the same test read model with deterministic fixture adapter, separate from authoritative saved game. Reference geometry, materials and animation budgets must be reviewed before performance comparison. D runs matched football workload only, not world score. Fixtures are explicitly synthetic; never present as player progress. No production runtime changes.

## Workload
1. Cold launch and first input, then warm resume; 5 repetitions each.
2. 10-minute solo loop: walk, turn, camera, collect, place, reject invalid placement, visit cabin, approach pitch, pause/resume, repeat; commands use deterministic expected outcomes.
3. Thirty scene transitions (world/pause/match), track active loops, listeners, subscriptions, audio and renderer resources after teardown.
4. 30-minute two-browser secure world session with existing 180-cycle gate retained; include seeded disconnect, foreground/background, reload and rejoin. Renderer-only fixtures cannot satisfy authoritative gameplay certification.
5. Physical two-iPhone 60-minute end-to-end session only after exact candidate passes browser and hosted gates. Record device, OS, browser, viewport, power and thermal state.

## Measurements and decision
Record cold/warm startup, frame p50/p95/p99 per visible player/window, frames >33.33ms, long tasks, input-to-visible feedback p95, draw calls where meaningful, JS heap/native renderer evidence where available, memory growth trend, errors, resource disposal, asset bytes, save/revision parity, recovery latency, energy/thermal symptoms and screenshots. Use identical viewport (320×568,390×844,844×390), fixture, action trace, engine version, network policy, graphics tier and device conditions. Record unsupported metrics as unavailable, never zero. Keep previous thresholds and timeouts. Hard veto: crash, unauthorized access, data loss, state divergence, duplicate reward, unsupported essential action. Next decision is based on evidence, not a weighted score that can hide veto failures. No engine choice until matched artifacts and human usability review. Physical Safari evidence cannot be inferred from emulation.
