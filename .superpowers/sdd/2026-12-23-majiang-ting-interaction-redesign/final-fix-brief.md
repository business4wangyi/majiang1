# Final-review fix wave — ting interaction redesign

Branch feat/majiang-ting-interaction (worktree .worktrees/feat-ting-interaction). Head before fixes: 87ac988.

## Finding 1 (Important, must fix)
After auto-host plays the game to the end, `GameSession.autoHost` stays true (`runAutoHostLoop` stops at ENDED without resetting), so the snapshot has `autoHost: true` + `phase: 'ended'`. In `docs/majiang/web-ui-prototype/app.js` `renderTingBar`, the bar is hidden only when `!hasWaits && !hosting`, so the ended table still shows the blue「托管中 · 取消」bar behind/after the result modal. Spec state diagram: 托管中 → 终局 → 弹结算.

Fix (UI only; do NOT change session/auto-host loop semantics):
- In `renderTingBar`: `bar.classList.toggle("hidden", model.phase === "ended" || (!hasWaits && !hosting));`
- In `tests/majiang/web-table-v3.test.ts`, describe「听口条与托管入口」, test「首次听牌提示一次…」or a new `it`: assert the `renderTingBar` body hides the bar on ended, e.g. `expect(body).to.match(/phase === "ended" \|\| \(!hasWaits && !hosting\)/);`
- In `scripts/test/majiang-web-e2e.js` `assertTingBarAutoHostViaUi`, after waiting for `#resultModal:not(.hidden)`, add `await page.waitForSelector('#tingBar.hidden', { state: 'attached', timeout: 10000 });`

## Finding 2 (Minor, cheap, include)
`src/majiang/core/rule-engine.ts` `isTing` lost its early exit (now always 34 canHu calls) — a perf regression on the AI discard path (`discard-ranker.ts` discardKeepsTing). Restore early exit without duplicating the dedupe loop logic, e.g. keep `getWaitingTiles` as is and make `isTing` early-exit by iterating the same dedupe with `return true` on first win. Acceptable minimal form:

```ts
  static isTing(player: Player, ghost: GhostIdentity | null = null): boolean {
    const seen = new Set<string>();
    return createFullTileSet().some((candidate) => {
      const key = `${candidate.type}-${candidate.value}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return this.canHu(player, candidate, {}, { ghost });
    });
  }
```
(If you see a cleaner way that shares the dedupe with getWaitingTiles without new abstractions, fine; keep it tiny.) Existing tests in tests/majiang/ting-waits.test.ts, ting-ghost-and-discard-guard.test.ts, ghost-discard.test.ts, discard-ranker.test.ts must pass. Also add one assertion that `isTing` is true for a tenpai hand in ting-waits.test.ts (e.g. in the「门清多面听」case: `expect(RuleEngine.isTing(p, null)).to.equal(true);`).

## Verification
- `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/ting-ghost-and-discard-guard.test.ts tests/majiang/ghost-discard.test.ts tests/majiang/discard-ranker.test.ts tests/majiang/web-table-v3.test.ts tests/majiang/auto-host.test.ts`
- `node --check docs/majiang/web-ui-prototype/app.js`
- `npm test` once (expect only the known pre-existing web-table-v3「副露牌面给出确定高度…」failure)
- `npm run majiang:web:e2e:full` once (expect E20 pass, 19 pass / E17 defer / 0 fail)

## Commit
One commit: `fix(majiang-ui): 托管打到终局后隐藏听口条，isTing 恢复提前返回` then `git push`. git add only changed files; never touch `.superpowers/`.
