---
title: "<一句话需求名>"
slug: "<短横线-slug>"
status: draft
# status: draft | in_review | approved | superseded
approved_by: ""
approved_at: ""
pages:
  - lobby
  - table
---

# PRD：\<需求名\>

> **Agent**：不得将 `status` 改为 `approved`。开发起点 = 本文件 `approved` + 已批 `ui/<页>-hifi.html` 范围。  
> **主轴**：`docs/product/product-ui-delivery-axis.md`

## 1. 背景与用户故事

- 谁：  
- 要什么：  
- 做成后多得到什么：  

## 2. 本领域失败模式（写功能前必扫）

| 失败模式 | 本需求如何避开 |
|----------|----------------|
| 例：用现状页拓印当设计 | 从本 PRD 画终态 hifi |
| 例：未接线画成可调 | P1 占位 +「未接入」 |
| 例：自动绿冒充可交付 | 账本人验清零 |

（按本页领域增删行；空表不得进入 in_review。）

## 3. 功能编号（开发锁）

| 编号 | 清单编号 | 页 | 一句话能力 | 优先级 | 验收观察点 | UI 稿 |
|------|----------|----|------------|--------|------------|-------|
| F-01 | PF-LOB-xx | lobby | … | P0 | … | `ui/lobby-hifi.html` |
| F-02 | PF-TBL-xx（新增） | table | … | P0 | … | `ui/table-hifi.html` |
| F-03 | PF-TBL-xx | table | … | P1 | 未接线时面仍保留，标「未接入」 | 同上 |

- **清单编号**：必须引用 [`majiang-feature-catalog.md`](../../majiang-feature-catalog.md) 的 `PF-*`；新能力先在清单加「📋 规划」行再写到这里，交付后回填清单状态。

- **P0**：本交付必通  
- **P1**：可占位未接入，但 hifi / 真页不得删块  

## 4. 硬不做

-  

## 5. 成功指标（草稿，未确认不作门禁）

| 指标 | 草稿值 | 用户已确认？ |
|------|--------|--------------|
| … | … | 否 |

## 6. 验收与人验索引

- 自动：功能编号 → 测试/e2e 场景 id（开发阶段回填）  
- 人验：同目录 `human-verify-ledger.md`；场景细则见 `docs/testing/manual-test-checklist.md`（`MJ-MAN-*`）  
- 状态句式：`docs/product/minimal-design-system.md`
