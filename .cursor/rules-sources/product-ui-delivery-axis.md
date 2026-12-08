# 产品 UI 交付主轴（叠层）

> **E0** — 改产品范围、整页 UI、验收或交付结论时 **MUST Read**。  
> **正文**：[`docs/product/product-ui-delivery-axis.md`](../../docs/product/product-ui-delivery-axis.md)。  
> **施工工具**：脊骨 / 波次 / 阶段 A·B 见 [`docs/product/delivery-flow.md`](../../docs/product/delivery-flow.md)（主轴第 3–5 阶段，不另立产品主轴）。

## 硬规矩（摘要）

1. 产品 → UI → 开发 → 验证 → 交付；不得跳过「已批 PRD + 已批 UI 稿」开刀。
2. Agent **不得自批** PRD / 整页 hifi；**不得自行核销**人验账本。
3. 新页从已批 PRD 画终态；未接线标 P1 占位并写「未接入」，禁止画成已生效。
4. 成功指标未被人确认前不作硬门槛。
5. 合并门禁：`npm run test:gate`；交付前该页 `human-verify-ledger.md` 无「待人验 / 打回」。
6. `MJ-MAN-*` 是场景清单；按页账本只登记待核销，细则不双写。
7. 日常开刀复制提示词与清单：`docs/product/daily-cut-prompt.md`。
