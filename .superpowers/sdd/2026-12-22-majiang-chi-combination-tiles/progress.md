# SDD ledger — plan: docs/superpowers/plans/2026-12-22-majiang-chi-combination-tiles.md

Workspace: /Users/felix/Desktop/AIUse/majiang/majiang1/.worktrees/feat-majiang-chi-combination-tiles
Branch: feat/majiang-chi-combination-tiles
MERGE_BASE: 6bc014e3a0d134e1b03248f78755387f435917f9
Commit policy: do not commit unless the human explicitly asks (plan Global Constraints + repo override). Review packages use working-tree diffs against recorded BASE.
Untracked docs copied into worktree: spec + plan (not committed).

Baseline: `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/meld-fixture.test.ts` → 36 passing, 1 failing (pre-existing, also red on develop): `副露牌面给出确定高度` — CSS uses a grouped selector `.meld-zone .tile-mini.has-tile-atlas,` so the test regex expecting `{` immediately after the first selector misses. Unrelated to this plan; do not “fix” unless Task 7 gate requires it. meld-fixture all green.

Task 1 BASE: 6bc014e3a0d134e1b03248f78755387f435917f9
Task 1 implementer: d39c1d20-1cf2-41a2-9ea4-6e64407d5f2c status DONE_WITH_CONCERNS (no commit)
Task 1 concerns noted (observations, not blocking Task 1 review):
- Enter contract regex is non-greedy to first `preventDefault(); return;`; current Enter handler's first such pair is the player_turn discard path. Task 4 must either place the multi-chi guard inside the capture window (before that first return) or the test will stay red. Plan Task 4 text inserts before `getPrimaryActionForPhase`, which is AFTER the discard return — later-task tension, not a Task 1 spec miss.
- Existing test title still says 过钮「小号暗印」; new 16px/44px contract coexists. Task 5 may need the old assertions to remain compatible.
Task 1 controller mocha re-run: 24 passing, 8 failing (7 new/changed RED + pre-existing meld-height). Matches implementer.
Task 1 review: spec ✅, quality Needs fixes. Two Important findings labeled plan-mandated:
1) Enter capture regex vs Task 4 insertion after discard early-return (plan:444-465; test.ts:134-136; app.js:2226-2229)
2) hide-chi proximity regex vs Task 3 shouldShowByPriority return false (plan:350-352; test.ts:128)
Human ruling (keep_plan_tests): keep Task 1 plan-verbatim contracts; later tasks must extra-satisfy the hide-chi proximity regex and the Enter capture window while keeping spec behavior. Do not rewrite Task 1 tests.
Task 1: complete (working tree vs 6bc014e, review findings parked by human ruling keep_plan_tests)
Task 2 BASE snapshot: working tree after Task 1 (HEAD still 6bc014e; no commit)
Task 2 implementer: ec79c961-ac47-4b8d-be19-e3bfcf0d8d0d DONE, no commit
Task 2 review: spec ✅, quality Approved. Controller mocha: 26 passing / 6 failing (DOM序+GD-CONV green; later contracts red; pre-existing meld-height red).
Task 2: minor (deferred): GD-CONV contract does not assert the new toggle condition verbatim
Task 2: minor (deferred): leftover old 吃法1 text render until Task 3
Task 2: complete (working tree, review clean)
Task 3 BASE snapshot: working tree after Task 2
Task 3 implementer: 74ba8650-b8f9-4753-9087-a0f4aca574f6 DONE, no commit
Task 3 review: spec ✅, quality Approved. Controller mocha+meld: 38 passing / 4 failing (Task 3 contracts green; Enter second assertion still red because capture window is discard early-return; CSS red; pre-existing meld-height red). meld-fixture 10/10.
Task 3: minor (deferred): Enter/number-key fallback to 过 until Task 4
Task 3: minor (deferred): __majiangE2e.getChiCombinations does not filter available/length===3
Task 3: complete (working tree, review clean)
Task 4 BASE snapshot: working tree after Task 3
Task 4 implementer: 2bfdda71-1855-4c32-b4b1-bac20fbbad9f DONE, no commit
Task 4 review: spec ✅, quality Approved. Controller mocha: 29 passing / 3 failing (Enter green; CSS red; pre-existing meld-height red).
Task 4: minor (deferred): 1-group Enter submit does not re-check disabled/submitting
Task 4: minor (deferred): no-primary Enter path still does not preventDefault
Task 4: complete (working tree, review clean)
Task 5 BASE snapshot: working tree after Task 4
Task 5 implementer: cf5cca8e-0184-47dc-a43c-61c7686a7e24 DONE, no commit
Task 5 review: spec ✅, quality Approved. Controller mocha: 31 passing / 1 failing (only pre-existing meld-height).
Task 5: minor (deferred): atlas tiles may show double chrome vs hand has-tile-atlas
Task 5: minor (deferred): wrap breakpoint 720 vs table narrow 820
Task 5: minor (deferred): narrow-screen chi tiles stay 44x60 while hand shrinks
Task 5: complete (working tree, review clean)
Task 6 BASE snapshot: working tree after Task 5
Task 6 implementer: f14459da-8ce5-411a-bd61-0dabf2bfb4b8 DONE, no commit
Task 6 review: spec ✅, quality Approved. Controller smoke 9/9; full 18 pass / E17 defer; E07 and E18 pass.
Task 6: minor (deferred): E18 premature-POST listener attached after UI waits (plan-verbatim)
Task 6: minor (deferred): generated e2e matrix still says 多组吃选组; plan forbids hand-edit
Task 6: complete (working tree, review clean)
Task 7 BASE snapshot: working tree after Task 6 (test-only task)
Task 7 implementer: cd3a26fb-d70b-4fb5-9201-073b29417a48 DONE_WITH_CONCERNS — 自动化已跑、待人验
Task 7 review: spec ✅, quality Approved
Task 7: minor (deferred): report said meld-fixture 9 tests; actual 10
Task 7: minor (deferred): dual-smoke not re-run after gate aborted
Task 7: complete (working tree, review clean; gate red on pre-existing meld-height; visual goldens stale)
Task 7: complete (working tree, review clean; gate red on pre-existing meld-height; visual goldens stale)
Final review: d5efb368-fa75-42f8-b424-337e17a6e002 Ready to merge? With fixes
Final findings for ONE fix wave:
- Critical: restore .superpowers/sdd/.gitignore (sdd-workspace overwrote it to *)
- Important: chi-combination atlas tiles double chrome vs hand has-tile-atlas
- Important: response-window 200ms rerender rebuilds chi group buttons
- Important: 1-group Enter submit chi 0 without submitting/disabled guard
Final fix implementer: f604696d-62b0-403f-9bae-aba2c1fd6d9b DONE, no commit
Final re-review: 92142cb5-bf5e-4efd-84ef-aed090dc6912 all 4 findings ADDRESSED, no new Critical/Important
Parked residuals (not load-bearing for this feature merge-prep):
- pre-existing meld-height contract / test:gate red on develop
- visual goldens stale; do not auto-update
- MJ-MAN-02/03/04/05/08 and spec checks 1-5 pending human
- spec check 3 has no hu+chi fixture
- minors: 720/820, narrow 44x60, matrix title, E18 late POST listener, Enter preventDefault, e2e helper filter
- re-review observation: debugTextTiles toggle may not refresh reused chi tiles
Final review: fix wave clean
Human acceptance: 自动化已跑、待人验
Browser verify on http://127.0.0.1:4110/: chi-multi-ready 3 groups, click middle -> meld 4/5/6万; chi-ready 1 group + 过 16px; formal table no GD-CONV
npm test: 3543 passing, 1 failing (pre-existing 副露牌面给出确定高度)
Work uncommitted. SDD workspace kept because there is no commit history of this work.
