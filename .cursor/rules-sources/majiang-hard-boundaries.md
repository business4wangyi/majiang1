# 本仓硬边界（麻将 / 棋类）

> **E0** — 改 UI、验收、交付结论时 MUST 遵守。规则正文以 Cursor `.cursor/rules` 为准。

1. **UI 不重写 core**：麻将 / 棋类 UI 不得重写 `src/*/core/` 权威规则判定（胡、吃、碰、杠、胜负）。
2. **自动化 ≠ 视觉冲顶**：功能自动化通过 ≠ 视觉冲顶通过；自动化通过 ≠ 人工验收通过。
3. **产物入库**：`docs/superpowers/{specs,plans}` 与可管理 `.superpowers` 产物须入库；运行时态不入库（见 `superpowers-artifacts.md`）。
4. **对人说明**：优先图表；主语言中文；专业英文名词首次中文解释（见 `communication-for-beginners.md`）。
5. **提交说明**：中文（见 `90-commit-policy` + `commit-policy-override.md`）。
6. **产品主轴**：产品 → UI → 开发 → 验证 → 交付 → 读 `docs/product/product-ui-delivery-axis.md`（开发起点 = 已批 PRD 功能编号 + 已批 UI 稿）。
7. **定封顶施工**：抬天花板 / 波次 / 脊骨 / UI 层 U0·U1·U2 / 冲顶 → 读 `docs/product/delivery-flow.md`（叠在主轴第 3–5 阶段，不另立产品主轴）。
