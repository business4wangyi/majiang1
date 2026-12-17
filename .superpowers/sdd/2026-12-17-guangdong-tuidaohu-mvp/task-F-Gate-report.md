# Task F-Gate 报告：门禁与人验登记

**日期**：2026-12-17  
**分支**：`feat/guangdong-tuidaohu-mvp`  
**结论**：门禁绿；人验项已登记为「待人验」；**未**自批核销；**未**宣称视觉冲顶毕业。

## 验收对照

| 项 | 结果 |
|----|------|
| `npm run test:gate` 绿 | 通过（`verify_test_gate: PASS`） |
| `human-verify-ledger.md` 登记待人验 | 已登记 3 条，状态均为「待人验」 |
| 不自批核销 | 遵守：核销人/核销日空白；交付前清点未勾 |
| 不宣称视觉冲顶 | 遵守 |

## 门禁

- **命令**：`npm run test:gate`（`bash scripts/test/verify_test_gate.sh`）
- **结果**：PASS（exit 0）
- **摘要**：
  - Stage1 dual smoke：`pass=4 skip=0 fail=0`
  - Stage2 web e2e smoke：`pass=8 fail=0 defer=0 skip=0`
  - 脚本末行：`verify_test_gate: PASS`
- **修复**：无（门禁一次即绿，未改代码）

## 人验登记

路径：`docs/product/prd/2026-12-17-guangdong-tuidaohu-mvp/human-verify-ledger.md`

| 范围 | 功能编号（摘要） | 状态 |
|------|------------------|------|
| 鬼牌局主路径整局 | F-02 / F-11 / F-20～F-25 | 待人验 |
| 无鬼局主路径整局 | F-03 / F-12 / F-24 | 待人验 |
| 同会话连续 ≥2 局累计 | F-08 / F-25 / F-26 | 待人验 |

交付前清点四项仍为未勾；须真人核销后方可宣称本 PRD 交付。

## 边界声明

- 自动化绿 ≠ 人工验收通过
- 自动化绿 ≠ 视觉冲顶通过
- 本任务按合同 **未 push**（覆盖「提交后必须推送」的默认仓规，以任务明文为准）

## 提交

- `4e7de38` — `docs(gate): 登记广东推倒胡 MVP 待人验项并记录门禁结果`
- 范围：人验账本 + 本报告
- **未 push**
