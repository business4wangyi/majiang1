# Task 7 报告：PRD 术语同步 + 全量回归 + 人工验收交接

**状态**：DONE_WITH_CONCERNS（文档已改并提交推送；单测、e2e 达标；视觉金标失败，但在基线提交上同样失败，不是本分支引起）

## 提交

- `87ac988` docs(majiang): PRD 术语允许听口用「听」，规格状态指向实施计划（已推送到 `origin/feat/majiang-ting-interaction`）

## 改动文件（按内容定位，未依赖行号）

| 文件 | 改动 |
|------|------|
| `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/prd.md`（第 40 行） | `…；无荣和/立直/听牌主文案` → `…；听口文案允许用「听」（如「听 5条 剩3」）；无荣和/立直主文案` |
| `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/ui/README.md`（第 19 行） | → `6. 术语广东化：胡/碰/杠/吃/过/抢杠胡；听口文案允许用「听」；无荣和/立直主文案。`（保留行尾两个空格的 Markdown 换行） |
| `docs/superpowers/specs/2026-12-22-majiang-ting-interaction-redesign-design.md`（第 3 行） | → `> **状态**：设计已人批；实施计划见 [2026-12-23 计划](../plans/2026-12-23-majiang-ting-interaction-redesign.md)`（计划文件存在） |

`.superpowers/` 下未暂存、未修改（仅新增本报告）。

## Step 2：`npm test`

- **3563 passing / 1 failing**
- 唯一失败：`CAP-T3 / MJ-T3-CENTER-01 / MJ-T3-TILE-01 副露牌面给出确定高度，避免图集百分比高度塌成空白`（`tests/majiang/web-table-v3.test.ts:163`）——已知的、与本分支无关的既有失败（develop 上同样失败）。
- 结论：满足「除该条外 0 failing」。

## Step 3：`npm run regression:web`

### e2e full：pass=19 / fail=0 / defer=1（E17）/ skip=0

| 场景 | 结果 | 耗时 ms |
|------|------|---------|
| E01 | pass | 2705 |
| E02 | pass | 3099 |
| E03 | pass | 1588 |
| E04 | pass | 4366 |
| E05 | pass | 0 |
| E06–E16 | pass | 1126–1442 |
| E17 | defer | 0 |
| E18 | pass | 1666 |
| E19 | pass | 1981 |
| E20（新增：听口条 / 出牌听角标 / 托管终局弹结算） | pass | 1935 |

### visual 金标：pass=0 / fail=2（未重写金标，未设置 `MAJIANG_VISUAL_UPDATE`）

| 帧 | 本分支 diffRatio | 基线 42a90dd diffRatio | 阈值 |
|----|------------------|-------------------------|------|
| lobby（大厅商业启动页） | 86.505% | 86.505%（截图字节完全一致） | 0.200% |
| table（局内桌响应态·可胡） | 48.863% | 48.894% | 0.200% |

差异图 / 实际帧路径（本分支）：
- 报告：`.tmp/acceptance/visual/majiang-web-visual.json`
- `.tmp/acceptance/visual/lobby-diff-1440x900.png`、`lobby-actual-1440x900.png`
- `.tmp/acceptance/visual/table-diff-1440x900.png`、`table-actual-1440x900.png`
- 金标：`docs/majiang/design-freeze/stage-b-lobby-commercial/2026-11-19-lobby-impl-desktop-1440x900.png`、`docs/majiang/design-freeze/stage-b-v3-table/2026-11-19-table-impl-desktop-1440x900.png`

基线对比（临时分离工作树 `/tmp/ting-base` @ 42a90dd，已 `git worktree remove --force` 清理；基线产物备份在 `/tmp/ting-base-visual/`）：
- 基线同样 2 帧失败、比例几乎一致 → **视觉失败早于本分支，原因是 2026-11-19 金标已远落后于当前桌面实现**（金标中牌墙、中央盘、按钮、手牌样式都与当前实现完全不同）。
- 本分支 vs 基线 table 实际帧，肉眼唯一可见差异：手牌标签「你的手牌」旁的「托管」勾选框被移除（Task 4 设计内的预期改动）。听口条在该金标数据下（无 `tingWaits`）正确隐藏，符合规格「预期不变」。
- 备注：基线工作树里 git 跟踪了部分 `node_modules`，按指示的 symlink 会落进已有目录内，故改用 `NODE_PATH=<主仓>/node_modules` 运行。

## Step 4：人工验收清单（交给用户，Agent 不自批，未标记通过）

| 项 | 怎么看 | 通过标准 |
|----|--------|----------|
| 听口条 | `?fixture=ting-peng-ready` 开局 | 手牌上方「听 6筒 剩N · 9筒 剩N」+ 末尾「托管」，位置与字号像正式产品 |
| 剩 0 灰显 | 局中某听口被看光 | 该项灰色加删除线 |
| 出牌角标 | `?fixture=ting-discard-ready` | 1筒、东风 左上有「听」；选中东风浮出「打出后 听 1筒 剩N」 |
| 托管态 | `?fixture=ting-off-ready` 点托管 | 整条变蓝，按钮「托管中 · 取消」，手牌不可点；点取消恢复 |
| 托管终局 | `?fixture=hu-ready` 点托管 | 直接弹结算，无残留「已选」 |
| 提示时机 | 上述各局 | 只在首次进入听牌时一次「已听牌，可点托管自动胡牌」；终局、托管中不弹 |

## 关注点

1. 视觉金标（lobby / table）在 develop 基线上已失败，需要人工决定是否另起任务按当前实现重拍金标（需人批，Agent 未改）。重拍后 table 帧会包含本分支「移除托管勾选框」的改动。
2. 单测既有失败「副露牌面给出确定高度…」仍在，与本分支无关。
3. 自动化通过 ≠ 视觉冲顶通过 ≠ 人工验收通过；上面的人工清单尚待用户走查。
