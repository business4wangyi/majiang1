# SDD ledger — plan: docs/superpowers/plans/2026-12-24-majiang-ai-selfplay-tuning.md
Note: concurrent commit 1920eb1 (perf: discard-ranker internals + battle script speedups) landed before Task 1; Task 2 batch mode adopts its speedups, Task 4 edits the new discard-ranker.
Note: single-file test cmd = node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('<file>')); m.run(f=>process.exitCode=f?1:0)"
Task 1: minor (deferred): restore test title claims default unaffected but asserts nothing; no-arg shuffle test only checks length; unit test imports scripts/training
Task 1: complete (commits 1920eb1..23de8a2, review clean)
Task 2: fix round 1/5 (3 addressed, 0 open — test asserts no softFail; GameOutcome.error?: string kept on softFail; silenceForBatch doc warns irreversible; commits dd3f01f..d5d3e12)
Task 2: minor (deferred): integration test prints ~5200 lines of game logs into npm test; each game shuffles twice (game.reset + startGame), first wasted
Task 2: complete (commits 23de8a2..d5d3e12, review clean)
Task 3: fix round 1/5 (2 addressed, 0 open — worker exit by signal/0 now rejects and kills siblings; worker count/seed range validated; commits 9bf16ab..e29df97)
Task 3: minor (deferred): Ctrl-C on parent leaves children; execArgv ts-node path resolved from cwd (run from repo root); msg cast unchecked
Task 3: measured: 800 games in 9.3s with 8 workers (~12s/1000 games); baseline /tmp/majiang-selfplay/baseline-4p1.json recorded at 9bf16ab
Task 3: complete (commits d5d3e12..e29df97, review clean)
Task 4: minor (deferred): trailing ukeire compare is dead at tolerance 0 (plan-mandated, correct); AIPlayer p1Params initial value aliases shared DEFAULT_P1_PARAMS (not mutated anywhere)
Task 4: equivalence: seeds 1-200 (800 games) byte-identical to baseline after parameterization
Task 4: complete (commits e29df97..5692335, review clean)
Task 5: minor (deferred): seeds with zero decided games still count toward n; single seed -> zero-width CI; test gaps (stage-1 upper==0.25, mutation count/direction coverage)
Task 5: minor -> carried into Task 6: all-softFail reads as 0% and silently rejects; Task 6 loop aborts if softFails > 5% of games in any evaluation
Task 5: complete (commits 5692335..cfede7a, review clean)
Task 6: controller check: extreme params vs default = 22.9% (30 seeds) while default vs default = exactly 25% zero-width -> params reach games; smoke exact-25% = no-op mutations (e.g. dangerSuit 2->3 keeps honor<suit order)
Task 6: minor (deferred): env vars not validated (NaN); gen0 baseline not saved until first challenger; 8h limit checked only between challengers; renderReport/loop untested beyond smoke; 5% guard per batch
Task 6: complete (commits cfede7a..af84dda, review clean)
Task 7: started formal loop
Final review: With fixes. User decisions: widen defenseTilesLeftMax to 12~72; zero-width exactly-25% stage-1 = no-change (no stage 2, not counted in streak); write back only if holdout championVsGen0.lower > 25%. Run 1 (old rules) stopped after 20 rejects, no promotion; moved to /tmp/majiang-selfplay/run1. Finding: defense never triggers at defaults (0/7616 decisions over 50 seeds; wall rarely <=24).
Final fix wave: 55cc12e, re-review clean (minor: report could misstate write-back if writeReport throws after defaults written). Run 2 started.
Task 7: complete (run 2: 34 challengers, 14 no-change, 0 promoted; defaults unchanged; artifacts committed)
