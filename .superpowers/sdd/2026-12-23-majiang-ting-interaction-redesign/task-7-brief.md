### Task 7: PRD 术语同步 + 全量回归 + 人工验收交接

**Files:**
- Modify: `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/prd.md:40`
- Modify: `docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/ui/README.md:19`
- Modify: `docs/superpowers/specs/2026-12-22-majiang-ting-interaction-redesign-design.md:3`（状态行）

- [ ] **Step 1: PRD 术语**

`prd.md` 第 40 行改为：

```markdown
| 日式术语抢主文案 | 胡/碰/杠/吃/过/抢杠胡；听口文案允许用「听」（如「听 5条 剩3」）；无荣和/立直主文案 |
```

`ui/README.md` 第 19 行改为：

```markdown
6. 术语广东化：胡/碰/杠/吃/过/抢杠胡；听口文案允许用「听」；无荣和/立直主文案。
```

规格状态行改为：

```markdown
> **状态**：设计已人批；实施计划见 [2026-12-23 计划](../plans/2026-12-23-majiang-ting-interaction-redesign.md)
```

- [ ] **Step 2: 全量单测**

Run: `npm test`
Expected: 0 failing

- [ ] **Step 3: Web 回归（含视觉金标）**

Run: `npm run regression:web`
Expected: e2e full 全绿；visual 金标若因手牌区新增元素超阈值——金标准备态是「可胡响应」示例数据（不含 `tingWaits`），听口条应隐藏，**预期不变**。若确实变化，停下报告差异图，不要擅自 `MAJIANG_VISUAL_UPDATE=1` 重写金标。

- [ ] **Step 4: 人工验收清单（交给用户，Agent 不自批）**

| 项 | 怎么看 | 通过标准 |
|----|--------|----------|
| 听口条 | `?fixture=ting-peng-ready` 开局 | 手牌上方「听 6筒 剩N · 9筒 剩N」+ 末尾「托管」，位置与字号像正式产品 |
| 剩 0 灰显 | 局中某听口被看光 | 该项灰色加删除线 |
| 出牌角标 | `?fixture=ting-discard-ready` | 1筒、东风 左上有「听」；选中东风浮出「打出后 听 1筒 剩N」 |
| 托管态 | `?fixture=ting-off-ready` 点托管 | 整条变蓝，按钮「托管中 · 取消」，手牌不可点；点取消恢复 |
| 托管终局 | `?fixture=hu-ready` 点托管 | 直接弹结算，无残留「已选」 |
| 提示时机 | 上述各局 | 只在首次进入听牌时一次「已听牌，可点托管自动胡牌」；终局、托管中不弹 |

- [ ] **Step 5: Commit（须用户授权）**

```bash
git add docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/prd.md docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/ui/README.md docs/superpowers/specs/2026-12-22-majiang-ting-interaction-redesign-design.md
git commit -m "docs(majiang): PRD 术语允许听口用「听」，规格状态指向实施计划"
git push
```

---

## 规格覆盖自检

| 规格条目 | 任务 |
|----------|------|
| §2 听口条常驻、剩 0 灰显、实时更新 | Task 3（数据）、Task 4（渲染，每次 `rerender` 读快照） |
| §2 出牌听提示（角标 + 浮层） | Task 3、Task 5 |
| §2 托管入口、托管色、「托管中 · 取消」 | Task 4 |
| §2 文案统一、删勾选框与角标 | Task 4 |
| §2 提示时机 | Task 4 `renderTingBar` |
| §2 口径一致 可开托管 ⇔ 听口非空 | Task 3 `computeCanEnableAutoHost` |
| §2 分层 UI 不自算 | Task 4 测试断言 app.js 不含 `getWaitingTiles/calculateShanten/canHu` |
| §3.3 终局立即弹结算并清选牌 | Task 0（§8 已修）+ Task 4 回归断言 |
| §4 PRD 同步 | Task 7 |
| §5 core `getWaitingTiles`、`isTing` 复用 | Task 1 |
| §6 三个快照字段、剩余公式、试打去重、指纹缓存 | Task 3 |
| §7 core / session / web 单测 / 浏览器 / 人工 | Task 1、2、3、4、5、6、7 |
