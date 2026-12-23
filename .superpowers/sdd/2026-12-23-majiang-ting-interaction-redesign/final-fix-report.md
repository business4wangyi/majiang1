# Final-review fix wave — report

Status: DONE
Commit: 94985b5 `fix(majiang-ui): 托管打到终局后隐藏听口条，isTing 恢复提前返回` (pushed: 87ac988..94985b5 feat/majiang-ting-interaction)

## Changes (5 files, +15 / -2)

| File | Change |
|---|---|
| `docs/majiang/web-ui-prototype/app.js` | `renderTingBar`: `bar.classList.toggle("hidden", model.phase === "ended" \|\| (!hasWaits && !hosting));` |
| `tests/majiang/web-table-v3.test.ts` | New `it('托管打到终局后听口条隐藏（autoHost 仍为 true）')` in「听口条与托管入口」, asserts `/phase === "ended" \|\| \(!hasWaits && !hosting\)/` in `renderTingBar` body |
| `scripts/test/majiang-web-e2e.js` | `assertTingBarAutoHostViaUi`: after `#resultModal:not(.hidden)`, `await page.waitForSelector('#tingBar.hidden', { state: 'attached', timeout: 10000 });` |
| `src/majiang/core/rule-engine.ts` | `isTing` restored early exit: same dedupe over `createFullTileSet()` with `.some(...)`, returns on first `canHu` hit. `getWaitingTiles` unchanged |
| `tests/majiang/ting-waits.test.ts` | 「门清多面听」case: `expect(RuleEngine.isTing(p, null)).to.equal(true);` |

GameSession / auto-host loop untouched. No UI wait/shanten computation added.

## Verification

1. Focused mocha (ting-waits, ting-ghost-and-discard-guard, ghost-discard, discard-ranker, web-table-v3, auto-host):
   `83 passing, 1 failing` — the only failure is the known pre-existing
   `CAP-T3 … 副露牌面给出确定高度，避免图集百分比高度塌成空白` (web-table-v3.test.ts:163, `.meld-zone .tile-mini.has-tile-atlas { height: 44px }` CSS contract).
   New tests confirmed: `✔ 门清多面听…` and `✔ 托管打到终局后听口条隐藏（autoHost 仍为 true）`.
2. `node --check docs/majiang/web-ui-prototype/app.js` → OK.
3. `npm test` → `3564 passing, 1 failing` (same pre-existing 副露牌面高度 failure only).
4. `npm run majiang:web:e2e:full` → exit 0:
   `{"suite":"full","summary":{"pass":19,"fail":0,"defer":1,"skip":0}, … "E17":0, "E20":1442 …}` (E17 deferred, E20 passed including the new `#tingBar.hidden` wait).

## Concerns

- None new. Pre-existing web-table-v3「副露牌面给出确定高度…」failure remains (out of scope, as expected by brief).
