# Task 4 报告：P1 参数化（默认值与现状逐局等价）

Status: DONE
Commit: 5692335 feat(majiang): P1 防守开关、危险度、有效牌容差改为可调参数，默认值 800 局逐局等价（已 push 到 origin/develop）

## 实现内容

- 新建 `src/majiang/strategy/heuristics/p1-params.ts`：`P1Params`、`ParamRange`、`P1_PARAM_SPACE`，再导出 `DEFAULT_P1_PARAMS`（与 brief 逐字一致）。
- 新建 `src/majiang/strategy/heuristics/p1-default-params.ts`：与 brief 逐字一致（2 空格缩进、末尾换行、注释行原文）。
- `defense-mode.ts`：`isDefenseMode(input, params = DEFAULT_P1_PARAMS)`，三处阈值读参数。
- `discard-ranker.ts`（按 1920eb1 后的现有代码套用 brief 意图）：
  - `DiscardRankContext.params?: P1Params`；
  - `scoreDanger(tile, visibleDiscards, params)`，仍在每个候选上计算（不进 byKind 缓存）；
  - 新增导出 `compareDiscardCandidates(a, b, defense, params)`（brief 原文）；
  - `scoreDiscardCandidates` 开头 `const params = ctx.params ?? DEFAULT_P1_PARAMS;`，原 sort 块整体替换为 `scores.sort((a, b) => compareDiscardCandidates(a, b, Boolean(ctx.defense), params));`；
  - 未动 byKind 缓存、`countUkeire`、`chooseDiscardIndexRespectingGhost`。
- `ai-player.ts`：`private p1Params = DEFAULT_P1_PARAMS`、`setP1Params(params)`（拷贝一份）；P1 分支把 `this.p1Params` 传给 `isDefenseMode` 与 `pickDiscardIndex`。
- `harness.ts`（shell/perl 编辑）：`PlayerSpec` 的 p1 分支加 `params?: P1Params`；`applySpec` 追加 `ai.setP1Params(...)`。

## TDD 证据

RED：
```
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/p1-params.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```
输出（TSError，编译失败）：
```
error TS2724: '"../../src/majiang/strategy/heuristics/discard-ranker"' has no exported member named 'compareDiscardCandidates'.
error TS2307: Cannot find module '../../src/majiang/strategy/heuristics/p1-params'
error TS2554: Expected 1 arguments, but got 2.   (isDefenseMode 第二参数)
error TS2353: ... 'params' does not exist in type 'DiscardRankContext'.
```
符合预期：模块/导出/参数均尚未存在。

GREEN（同一命令）：
```
p1-params · 默认值与搜索范围  ✔ ✔
p1-params · 策略读参数        ✔ ✔ ✔
5 passing (12ms)
```

## npm test

`3625 passing (12s)`，无 failing。（`npx tsc --noEmit -p .` 仅报一个既有无关错误：`src/tic-tac-toe/strategy/trainers/train-qlearning-logged.ts(49,87)`，非本任务改动。）

## 等价验收（门禁）

```
ls -l /tmp/majiang-selfplay/baseline-4p1.json   # 86770 字节，未改动
time npx ts-node --transpile-only scripts/training/majiang/selfplay/record-winners.ts 1 200 p1 /tmp/majiang-selfplay/after-4p1.json 8
  → 写入 800 局，用时 8 秒（总 8.5s wall）
cmp /tmp/majiang-selfplay/baseline-4p1.json /tmp/majiang-selfplay/after-4p1.json && echo 等价
  → 等价
```
800 局逐字节一致。

## 改动文件

1. src/majiang/strategy/heuristics/p1-params.ts（新）
2. src/majiang/strategy/heuristics/p1-default-params.ts（新）
3. src/majiang/strategy/heuristics/defense-mode.ts
4. src/majiang/strategy/heuristics/discard-ranker.ts
5. src/majiang/strategy/agents/ai-player.ts
6. scripts/training/majiang/selfplay/harness.ts
7. tests/majiang/p1-params.test.ts（新）

## 自审

- 容差 0 时比较器与旧 sort 分支顺序完全一致（有效牌不等先按有效牌；相等时后续的有效牌分支恒相等），等价验收佐证。
- 未触碰 core 规则判定与 ui。
- `p1-params.ts` ↔ `p1-default-params.ts` 互相引用（仅 `import type` 一侧），运行时无循环依赖问题。

## 顾虑

- 无。工作区中 `.superpowers/sdd/.gitignore` 的修改是先前存在的，未暂存、未提交。
