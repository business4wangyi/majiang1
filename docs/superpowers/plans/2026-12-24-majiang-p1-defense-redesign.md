# 麻将 P1 AI 防守重做实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为麻将 P1 AI 增加精细 4 档危险度（熟张 / 字牌 / 幺九 / 中张）与软硬结合防守打分权重，保证默认参数 800 局逐局等价，并通过现有自我对弈调参循环搜索更优参数。

**Architecture:** 在 `p1-params.ts` 与 `p1-default-params.ts` 中扩展 `dangerMiddle`（默认 `2`）和 `defenseDangerWeight`（默认 `0`），放宽 `defenseTilesLeftMax` 搜索上限到 `84`；在 `discard-ranker.ts` 中拆分中张与幺九危险度，并在 `compareDiscardCandidates` 中支持 `defenseDangerWeight > 0` 的同向听软防守折算。

**Tech Stack:** TypeScript, Mocha + Chai, `ts-node`, 现有 `scripts/training/majiang/selfplay/` 评测与调参框架。

## Global Constraints

- 不改动 `src/majiang/core/` 权威规则层与任何 UI。
- 默认参数改造前后 200 种子（800 局）逐局胜者必须 100% 一致。
- 提交说明范围名英文、正文中文，例如 `feat(majiang): ...`，每完成一个任务即提交并推送。
- 不改动 `.superpowers/sdd/.gitignore`。
- 单文件测试命令：`node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('<file>')); m.run(f=>process.exitCode=f?1:0)"`。

---

### Task 1: 扩展 `P1Params` 与默认参数并更新参数单测

**Files:**
- Modify: `src/majiang/strategy/heuristics/p1-params.ts`
- Modify: `src/majiang/strategy/heuristics/p1-default-params.ts`
- Test: `tests/majiang/p1-params.test.ts`

**Interfaces:**
- Produces: `P1Params`（8 字段，新增 `dangerMiddle: number`、`defenseDangerWeight: number`）、`P1_PARAM_SPACE`、`DEFAULT_P1_PARAMS`

- [ ] **Step 1: 在 `tests/majiang/p1-params.test.ts` 更新 8 参数默认值与搜索空间断言**

将 `DEFAULT_P1_PARAMS` 与 `P1_PARAM_SPACE` 的期望对象补充 `dangerMiddle: 2`、`defenseDangerWeight: 0`，并将 `defenseTilesLeftMax.max` 更新为 `84`。

- [ ] **Step 2: 运行单测确认失败**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-params.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: FAIL（缺少 `dangerMiddle`、`defenseDangerWeight`，且 `defenseTilesLeftMax.max` 为 72）。

- [ ] **Step 3: 更新 `p1-params.ts` 与 `p1-default-params.ts`**

在 `src/majiang/strategy/heuristics/p1-params.ts` 中：
- `P1Params` 新增：
  - `dangerMiddle: number;`（场上未出现过的中张 2~8 危险值）
  - `defenseDangerWeight: number;`（防守模式下每点危险度折算的有效牌惩罚；0 为旧版硬防守）
- `P1_PARAM_SPACE` 更新：
  - `defenseTilesLeftMax: { min: 12, max: 84, step: 4 }`
  - `dangerMiddle: { min: 1, max: 5, step: 1 }`
  - `defenseDangerWeight: { min: 0, max: 6, step: 1 }`

在 `src/majiang/strategy/heuristics/p1-default-params.ts` 中补齐：
- `dangerMiddle: 2`
- `defenseDangerWeight: 0`

- [ ] **Step 4: 运行单测与 `selfplay-tuning.test.ts` 确认通过**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-params.test.ts')); m.addFile(require('path').resolve('tests/majiang/selfplay-tuning.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: PASS。

- [ ] **Step 5: 提交并推送**

```bash
git add src/majiang/strategy/heuristics/p1-params.ts src/majiang/strategy/heuristics/p1-default-params.ts tests/majiang/p1-params.test.ts
git commit -m "feat(majiang): 扩展 P1 PARAMS 支持中张危险度与软防守权重"
git push
```

---

### Task 2: 实现 4 档危险度与软硬结合防守排序

**Files:**
- Modify: `src/majiang/strategy/heuristics/discard-ranker.ts:85-115`
- Test: `tests/majiang/p1-params.test.ts`

**Interfaces:**
- Consumes: `P1Params.dangerMiddle`, `P1Params.defenseDangerWeight`
- Produces: 更新后的 `scoreDanger` 与 `compareDiscardCandidates`

- [ ] **Step 1: 在 `tests/majiang/p1-params.test.ts` 新增 3 个测试用例**

1. **4 档危险度区分中张与幺九**：当 `dangerSuit: 1, dangerMiddle: 4, dangerHonor: 3` 且处于硬防守（`defense: true, defenseDangerWeight: 0`）时，优先打出幺九（1、9）而非中张（2~8）或字牌。
2. **软防守（`defenseDangerWeight > 0`）同向听折算**：两个同向听候选 `a(ukeire=20, danger=3)` 与 `b(ukeire=15, danger=1)`，在 `defenseDangerWeight = 2` 时 `a` 得分 `14 > b` 得分 `13` 选 `a`；在 `defenseDangerWeight = 3` 时 `a` 得分 `11 < b` 得分 `12` 选 `b`。
3. **软防守不拆向听**：候选 `a(shantenAfter=1, ukeire=10, danger=4)` 与 `b(shantenAfter=2, ukeire=20, danger=0)`，在 `defense: true, defenseDangerWeight: 3` 时优先选 `a`（保 1 向听），而在 `defenseDangerWeight: 0`（硬防守）时优先选 `b`（危险度第一）。

- [ ] **Step 2: 运行单测确认新用例失败**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-params.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: FAIL。

- [ ] **Step 3: 修改 `src/majiang/strategy/heuristics/discard-ranker.ts`**

更新 `scoreDanger`：
```ts
function scoreDanger(tile: Tile, visibleDiscards: Tile[] | undefined, params: P1Params): number {
  const seen = new Set((visibleDiscards ?? []).map(tileKey));
  if (seen.has(tileKey(tile))) return 0;
  if (tile.type === TileType.FENG || tile.type === TileType.JIAN) return params.dangerHonor;
  if (tile.value === 1 || tile.value === 9) return params.dangerSuit;
  return params.dangerMiddle;
}
```

更新 `compareDiscardCandidates`：
```ts
export function compareDiscardCandidates(
  a: DiscardCandidateScore,
  b: DiscardCandidateScore,
  defense: boolean,
  params: P1Params
): number {
  if (defense && params.defenseDangerWeight === 0 && a.danger !== b.danger) {
    return a.danger - b.danger;
  }
  if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
  if (defense && params.defenseDangerWeight > 0) {
    const scoreA = a.ukeire - a.danger * params.defenseDangerWeight;
    const scoreB = b.ukeire - b.danger * params.defenseDangerWeight;
    if (scoreA !== scoreB) return scoreB - scoreA;
    if (a.danger !== b.danger) return a.danger - b.danger;
    if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
    if (a.legacyValue !== b.legacyValue) return a.legacyValue - b.legacyValue;
    return a.index - b.index;
  }
  if (Math.abs(a.ukeire - b.ukeire) > params.ukeireTolerance) return b.ukeire - a.ukeire;
  if (a.danger !== b.danger) return a.danger - b.danger;
  if (a.ukeire !== b.ukeire) return b.ukeire - a.ukeire;
  if (a.legacyValue !== b.legacyValue) return a.legacyValue - b.legacyValue;
  return a.index - b.index;
}
```

- [ ] **Step 4: 运行单元测试确认通过**

Run:
```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-params.test.ts')); m.addFile(require('path').resolve('tests/majiang/selfplay-tuning.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
Expected: PASS。

- [ ] **Step 5: 提交并推送**

```bash
git add src/majiang/strategy/heuristics/discard-ranker.ts tests/majiang/p1-params.test.ts
git commit -m "feat(majiang): 实现 4 档危险度与软硬结合防守排序"
git push
```

---

### Task 3: 逐局等价门禁 + 正式调参评测与诊断复测

**Files:**
- Artifact: `models/majiang/selfplay/report.md`, `models/majiang/selfplay/champions.json`（由调参循环自动生成）
- Possibly modified: `src/majiang/strategy/heuristics/p1-default-params.ts`（仅当冠军通过写回门槛时由循环自动更新）

- [ ] **Step 1: 导出改造后默认参数的 200 种子（800 局）逐局胜者，与改造前（`e25c760`）对比逐局等价**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/after-800.json 8
```
Expected: 与改造前基准 0 差异（100% 逐局等价）。

- [ ] **Step 2: 运行正式自我对弈调参循环（8 进程）**

Run:
```bash
npx ts-node --transpile-only scripts/training/majiang/selfplay/selfplay-loop.ts
```
监控 `models/majiang/selfplay/selfplay.log` 直到完成。

- [ ] **Step 3: 复跑 800 局诊断脚本，对比优化前后的放铳率与胜率，并提交调参报告**

```bash
git add models/majiang/selfplay/report.md models/majiang/selfplay/champions.json src/majiang/strategy/heuristics/p1-default-params.ts
git commit -m "chore(majiang): 更新防守重做后的 P1 自我对弈调参结果"
git push
```
