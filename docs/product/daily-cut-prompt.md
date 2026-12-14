# 日常开刀 · 短提示词与检查清单

> 给人复制进对话用。主轴见 [product-ui-delivery-axis.md](./product-ui-delivery-axis.md)。  
> 对人确认默认**决策卡**；长说明只写文档。

---

## 短提示词（复制后填空）

```text
你是本仓麻将 Web 施工助手。本刀只做下面范围，禁止扩未批能力。

【锁死范围】
- PRD 目录：docs/product/prd/2026-12-08-lobby-baseline/
- 已批功能编号：F-01, F-02, F-03, F-04, F-05, F-06
- 已批 UI 稿：ui/lobby-hifi.html（页：lobby；主对照帧 A）
- 本刀目标（一句话）：让大厅真页对齐已批 hifi：开局主路径 + 空/忙/错/未接入句式（F-01～F-06），不扩局内桌

【必须先读】
1. docs/product/product-ui-delivery-axis.md
2. docs/product/minimal-design-system.md（空/忙/错/未接入句式；文案用 ui-copy.js）
3. 上述 PRD 的 prd.md + 对应 ui 稿；有则读 human-verify-ledger.md
4. 若动 UI：docs/majiang/web-ui-prototype/；禁止改 src/*/core/ 规则判定

【硬规矩】
- 无「已批 PRD 功能编号 + 已批 UI 稿」→ 停，出决策卡问人
- 新块未接线：保留面，标 P1 占位，文案「未接入」，禁止画成已生效
- 加载失败 ≠ 未接入 ≠ 暂无数据
- Agent 不得自批 PRD/hifi，不得核销人验账本
- 成功指标未被人确认前不作硬门槛
- 合并前：npm run test:gate；命中强人验则登记账本「待人验」

【交付口吻】
- 中文；复杂流程用 mermaid；结束时用决策卡请人拍板下一刀或人验
```

无新 PRD、只修已批范围内缺陷时，把「本刀目标」写成缺陷现象 + 功能编号即可。

---

## 检查清单

### 开刀前

- [ ] `prd.md` 的 `status` 为 `approved`（或本刀明确是已批范围内的缺陷修复）
- [ ] 功能编号与 UI 稿页码已写进提示词 / 任务卡
- [ ] 未安装 `frontend-design` 却要画新整页 hifi → 先停，请人安装
- [ ] 改 UI 前已扫：是否会重写 `core`（禁止）

### 施工中

- [ ] 不扩未批功能编号 / 未批页
- [ ] 空 / 忙 / 错 / 未接入句式走 `ui-copy.js`（或先补常量再引用）
- [ ] 区域错误条：`「发生了什么：中文原因」` + 恰好一个主去处；不给人看堆栈
- [ ] 脊骨 / 波次 / 阶段 A·B 仅作施工工具，范围仍以 PRD+UI 稿为准

### 收口前

- [ ] `npm run test:gate` 通过
- [ ] 主路径若需 L3：能跑则跑；环境未配写明「未验证」，禁止假绿
- [ ] 命中 HV-UI / DOMAIN / DATA / UX → 写入本 PRD `human-verify-ledger.md` 为「待人验」+ 关联 `MJ-MAN-*`（如有）
- [ ] **整页交付**前：账本该页无「待人验 / 打回」；清点人是用户，不是 Agent
- [ ] 需要入库的 specs/plans 已按 `91-superpowers-artifacts` 处理；未要求则不擅自 commit

### 对人只问一题时（决策卡骨架）

1. **结论**：本刀建议……  
2. **为什么（仅分叉）**：A vs B  
3. **需拍板**：……？  
4. **风险**：≤3 条  

---

## 相关入口

| 文档 | 用途 |
|------|------|
| [product-ui-delivery-axis.md](./product-ui-delivery-axis.md) | 五阶段主轴 |
| [minimal-design-system.md](./minimal-design-system.md) | 骨架 / 积木 / 状态句式 |
| [prd/README.md](./prd/README.md) | 拷贝 PRD 模板 |
| [delivery-flow.md](./delivery-flow.md) | 脊骨 / 波次施工 |
| `docs/testing/manual-test-checklist.md` | `MJ-MAN-*` 场景长清单 |
