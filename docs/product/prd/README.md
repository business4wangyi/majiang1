# PRD 目录约定

> 主轴：[../product-ui-delivery-axis.md](../product-ui-delivery-axis.md)  
> 模板：复制 `_template/` → `<YYYY-MM-DD>-<slug>/` 后改写；**不要**在 `_template` 里填真实需求。

## 新建一次需求

```bash
# 在仓库根目录
cp -R docs/product/prd/_template docs/product/prd/$(date +%F)-your-slug
```

然后：

1. 改 `prd.md` 文首 `status` / 功能表；写需求前先扫本领域失败模式  
2. **人批**后把 `status` 改为 `approved`（Agent 不得自批）  
3. 在 `ui/` 按 [ui/README.md](_template/ui/README.md) 放整页 hifi  
4. 开发 / 合并时往 `human-verify-ledger.md` 登记待人验；**整页交付前**由用户核销清零  

## 目录形状

```text
docs/product/prd/
  README.md                 ← 本说明
  _template/                ← 只作拷贝源
    prd.md
    .memlog.md              ← 决策备忘（可选）
    human-verify-ledger.md
    ui/
      README.md             ← 放置约定
  2026-12-08-example-slug/  ← 真实 PRD（示例名）
    ...
```

历史 `docs/majiang/design-freeze/` 高保真可作对照；**新页默认**落在对应 PRD 的 `ui/`。

日常开刀复制提示词：[../daily-cut-prompt.md](../daily-cut-prompt.md)
