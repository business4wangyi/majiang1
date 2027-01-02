# 麻将 `p1_mc` 出牌搜索剪枝实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让测试档 `p1_mc` 的出牌搜索少做没用的假打，鬼牌搜索有机会在 1.5 秒内算完；比较标准仍是终局净得分。

**Architecture:** 出牌入口用与上一代相同的排序做前 3 名裁剪和向听跳过。搜索循环在第一遍结束后按净得分差 4 分决定谁能打第二遍。吃碰杠点炮搜索不走这三刀。超时回退、公开信息、模拟陪练都不改。

**Tech Stack:** TypeScript、Mocha + Chai、`npm test`

**Spec:** `docs/superpowers/specs/2026-12-31-majiang-p1-mc-prune-design.md`

## Global Constraints

- 工作区：独立 worktree `feat/p1-mc-search`，不回主仓 `develop` 改。
- 大厅默认仍是 `p1_enhanced`。未过线不得把 `p1_mc` 写成默认。
- 搜索只用公开信息；模拟四家固定上一代 `p1` + `DEFAULT_P1_PARAMS`；`rolloutLock` 禁止模拟里再搜索。
- 默认仍是 `worlds: 2`、`timeLimitMs: 1500`。超时仍丢样本并回退。
- 本仓默认不主动提交。计划里的 Commit 步骤一律跳过，除非用户点名。
- 实现后先无鬼小样本，不开 1 万局，不重开已停的鬼牌评测。
- `npx mocha -r ts-node/register` 会失败。单文件用项目现有 Mocha 装载方式跑；全量用 `npm test`。
- `silenceForBatch` 禁止在 mocha 里调用。

## Review Focus

- 上一代要打的那张若不在排序前 3，仍必须进入模拟；漏掉会让对照失真。
- 向听没有拉开时不得整手跳过，否则新算法会悄悄变回上一代。
- 第一遍落后不足 4 分的牌必须还能打第二遍，避免一次运气结果定胜负。
- 出牌以外的吃、碰、杠、点炮候选不得被前 3 名裁剪误伤。
- 超时、锁、现场恢复这些旧保底在剪枝后仍要成立。

---

### Task 1: 出牌候选裁剪纯函数

**Files:**
- Create: `src/majiang/strategy/mc/p1-mc-prune.ts`
- Modify: `src/majiang/strategy/mc/p1-mc-config.ts`
- Test: `tests/majiang/p1-mc-prune.test.ts`

**Interfaces:**
- Consumes: `McAction`、`tileKey`、`DiscardCandidateScore`
- Produces:
  - `DEFAULT_P1_MC_CONFIG` 增加 `keepTop: 3`、`earlyStopGap: 4`、`skipShantenGap: 1`
  - `pruneDiscardCandidates(opts: { candidates: McAction[]; fallback: McAction; ranked: DiscardCandidateScore[]; keepTop: number }): McAction[]`
  - `shouldSkipDiscardSearch(opts: { candidates: McAction[]; fallback: McAction; ranked: DiscardCandidateScore[]; skipShantenGap: number }): boolean`

- [ ] **Step 1: Write the failing test**

`tests/majiang/p1-mc-prune.test.ts` 至少锁这 4 条：

1. 排序有 5 种牌、`keepTop=3` 时，结果只含前 3 种；若 fallback 是第 5 名，结果仍含 fallback。
2. fallback 打出后向听为 1、其余都为 2 且 `skipShantenGap=1` 时，`shouldSkipDiscardSearch` 为真。
3. 存在另一种牌打出后向听也是 1 时，不得跳过。
4. 非出牌候选原样返回，不按前 3 名裁剪。

- [ ] **Step 2: Run test to verify it fails**

Run: `npx mocha --no-config --require ts-node/register --timeout 10000 tests/majiang/p1-mc-prune.test.ts`

若该命令因项目装载失败，改用能跑通单文件的现有 Mocha 入口。不得改用会失败的裸 `npx mocha -r ts-node/register` 而不核对报错。

Expected: FAIL，因为裁剪函数还不存在。

- [ ] **Step 3: Implement prune helpers and config defaults**

`pruneDiscardCandidates`：非出牌候选原样返回；出牌按 `ranked` 的牌种首次出现顺序取前 `keepTop`，再补上 fallback。  
`shouldSkipDiscardSearch`：找不到 fallback 的向听则不跳过；其余每一种出牌候选的向听都 `>= fallbackShanten + skipShantenGap` 才跳过。

- [ ] **Step 4: Run test to verify it passes**

Expected: PASS

- [ ] **Step 5: Commit**

跳过。用户未要求提交。

---

### Task 2: 第一遍后按净得分早停

**Files:**
- Modify: `src/majiang/strategy/mc/p1-mc-search.ts`
- Test: `tests/majiang/p1-mc-search.test.ts`

**Interfaces:**
- Consumes: `earlyStopGap`，默认 4
- Produces: `searchMcAction` 在 `worlds>=2` 时，第一遍结束后丢掉落后当前最好分 `earlyStopGap` 及以上的候选；只剩 1 个有效候选则不再打后续世界。

- [ ] **Step 1: Write the failing test**

在 `p1-mc-search.test.ts` 增加：用可注入的假 `now` 不够，必须能数出第二遍模拟次数。给 `P1McConfig` 增加可选 `rollout` 替身仅当现有搜索无法观察次数；优先从搜索结果和调用次数观察。

最小行为：3 个出牌候选、`worlds=2`、`earlyStopGap=4`。第一遍分数为 `10, 6, 1`。第二遍只允许分数为 10 和 6 的候选再模拟，分数为 1 的不得再模拟。

- [ ] **Step 2: Run test to verify it fails**

Expected: FAIL，因为现在每个候选都会打满两遍。

- [ ] **Step 3: Implement early stop in `runWorldSearch`**

每个世界只模拟仍存活的候选。一个世界全部完成后，若还有后续世界：有效候选按当前平均分，落后最好分 `>= earlyStopGap` 的移出；失败候选移出。存活不足 1 则按旧规则回退。

- [ ] **Step 4: Run test to verify it passes**

同时跑原有「超时回退」「锁上不搜」「现场恢复」用例，确认旧保底还在。

- [ ] **Step 5: Commit**

跳过。

---

### Task 3: 出牌入口接上三刀

**Files:**
- Modify: `src/majiang/strategy/agents/ai-player.ts`
- Test: `tests/majiang/p1-mc-search.test.ts`

**Interfaces:**
- Consumes: Task 1 的两个函数；与 `getAIMove` 相同的排序上下文
- Produces: `chooseDiscardIndexMc` 在搜索前可能直接返回上一代出牌；否则只把裁剪后的出牌候选交给 `searchMcAction`

- [ ] **Step 1: Write the failing test**

锁住：`p1_mc` 出牌搜索收到的候选数不超过「前 3 名 + 可能补上的 fallback」；向听明显拉开的手，`chooseDiscardIndexMc` 的结果等于 `getAIMove`，且不进入完整两遍全候选模拟。吃碰搜索候选不被裁成 3 个出牌。

- [ ] **Step 2: Run test to verify it fails**

Expected: FAIL，因为现在仍把全部去重出牌候选送进搜索。

- [ ] **Step 3: Wire pruning in `chooseDiscardIndexMc`**

抽出与 `getAIMove` 相同的 P1 排序上下文，避免两套排序。先 `shouldSkipDiscardSearch`，再 `pruneDiscardCandidates`。不足 2 个候选则直接返回上一代下标。`decideCallMc` / `decideRonMc` 不改候选来源。

- [ ] **Step 4: Run related tests then `npm test`**

Expected: 相关用例通过；`npm test` 无新增失败。若仓库里已有失败，按名字记录，不假装全绿。

- [ ] **Step 5: Commit**

跳过。

---

### Task 4: 无鬼小样本

**Files:**
- 不改仓库代码。探测脚本可放 `/tmp`，不入库。

**Interfaces:**
- Consumes: 剪枝后的 `p1_mc`
- Produces: 无鬼小样本的每局耗时、改招比例、超时比例、小样本净得分

- [ ] **Step 1: Run a no-ghost small sample**

思考停顿关闭，1 家 `p1_mc` 对 3 家上一代。种子少量即可，例如 1～5。记录 4 个数。

- [ ] **Step 2: Read the four numbers against the spec**

耗时是否低于现版约 9～10 秒/局；改招是否掉到接近 0；超时是否变差；小样本净得分是否明显恶化。小样本不当正式棋力结论。改招接近 0 则停下来报告，不擅自放宽数字。

- [ ] **Step 3: Do not start ghost 10000 or no-ghost 10000**

无鬼小样本看起来有希望，也先报告，等用户决定是否补鬼牌小样本。

- [ ] **Step 4: Commit**

跳过。
