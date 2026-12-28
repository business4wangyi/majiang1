# Task 8 Report: 测试档 p1_mc，默认与军师不动

## Status

DONE_WITH_CONCERNS

## What I implemented

登记可选档 `p1_mc`（搜索试打）。大厅默认档仍是 `p1_enhanced`。军师理由不改：对局档是 `p1_mc` 时，`buildAiAdvice` 仍按 `p1_enhanced` 生成。未改大厅 HTML（Task 10）、未改评测脚本（Task 9）、未重写军师理由文案。

锁定接口：

- `AiProfileId = 'p1_enhanced' | 'legacy' | 'p1_mc'`
- `AI_PROFILE_IDS = ['p1_enhanced', 'legacy', 'p1_mc']`
- `p1_mc` 档：`strategy: 'p1_mc'`，`p1Params: DEFAULT_P1_PARAMS`，文案「搜索试打」
- `DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`
- `resolveAiProfileFromStrategy('p1_mc') === 'p1_mc'`
- `GameSession.computeAiAdvice`：当 `this.aiProfile === 'p1_mc'` 时，传给 `buildAiAdvice` 的 `profileId` 改为 `'p1_enhanced'`

接线：

1. `parseAiProfile` 继续只认 `AI_PROFILE_IDS`；`p1_ev` 仍抛错。
2. `GameSession.create` 已按 `cfg.strategy` 设置三家 AI，无需另写规则。
3. 快照上的 `aiProfile` 仍是对局档 `p1_mc`；只有建议生成用的 `profileId` 改走 `p1_enhanced`。

## Tests and results

RED（Step 1–2）命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/ai-profiles.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

实际 RED：`ts-node` 编译失败，exit 1：

```
tests/majiang/ai-profiles.test.ts(26,35): error TS2345: Argument of type '"p1_mc"' is not assignable to parameter of type 'AiProfileId'.
```

GREEN（Step 5）命令：

```bash
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.timeout(30000); ['tests/majiang/ai-profiles.test.ts','tests/majiang/integration/api-ai-assist.test.ts'].forEach(f=>m.addFile(require('path').resolve(f))); m.run(f=>process.exitCode=f?1:0)"
```

结果：`14 passing (201ms)`，exit 0。默认开局不传 `aiProfile` 仍是 `p1_enhanced`。`p1_mc` 开局后三家 `getDiscardStrategy() === 'p1_mc'`，辅助建议仍生成，`aiAdvice.profileId === 'p1_enhanced'`。

全量单元：

```bash
npm run test:unit
```

结果：`3591 passing (16s)`，exit 0。比 Task 7 报告的 3590 多 1 条档位用例。

全量集成：

```bash
npm run test:integration
```

结果：`152 passing (16s)`，exit 0。

`DEFAULT_AI_PROFILE` 仍为 `'p1_enhanced'`。`parseAiProfile('p1_ev')` 仍抛错。

## TDD Evidence

### RED

先改档位测试期望并新增 `p1_mc` 断言。失败原因是 `AiProfileId` 尚未登记 `p1_mc`，不是用例写错。

### GREEN

档位表、策略映射、军师画像覆盖落地后，档位与集成测试全绿。集成断言核对三家搜索策略，以及军师仍按新 AI 画像出建议。

## Files changed

- `src/majiang/strategy/heuristics/ai-profiles.ts` — 登记 `p1_mc`；`resolveAiProfileFromStrategy` 映射搜索策略
- `src/majiang/session/game-session.ts` — `computeAiAdvice` 在对局档为 `p1_mc` 时改传 `p1_enhanced`
- `tests/majiang/ai-profiles.test.ts` — 三档期望、解析、策略映射
- `tests/majiang/integration/api-ai-assist.test.ts` — `p1_mc` 开局策略与军师建议
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-8-report.md` — 本报告

未改 `src/majiang/strategy/agents/ai-player.ts`：`resolveAiProfileFromStrategy` 实际在 `ai-profiles.ts`，Task 6 已接受 `DiscardStrategy 'p1_mc'`。未改大厅 HTML，未改评测脚本，未改 core 胡/吃/碰/杠判定。

## Self-review

- 完整性：锁定类型、档位表、默认档、解析拒绝、军师覆盖均已落地。
- 默认不动：不传 `aiProfile` 仍是 `p1_enhanced`。
- 军师不动：建议 `profileId` 走 `p1_enhanced`，不解释搜索分数。
- YAGNI：未改大厅按钮与评测入口。

## Concerns

1. **brief 文件清单写了 `ai-player.ts`**：映射函数在 `ai-profiles.ts`，本任务未改 `ai-player.ts`。
2. **RED 形态**：brief 预期断言失败；实际是 `p1_mc` 尚未加入 `AiProfileId` 的 TS2345。
3. **大厅尚未出现第三档**：Task 10 才改 UI。网页现在无法从大厅点选「搜索试打」。
4. **自动化通过不等于人工验收**：本任务不改 UI，未提示新的 `MJ-MAN-*` 签字项。
