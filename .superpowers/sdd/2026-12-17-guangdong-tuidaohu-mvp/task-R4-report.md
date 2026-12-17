# Task R4 Report: 硬不做护栏（R-04）+ 关错误花（F-15 规则侧）

## Status

DONE

## Summary

锁定推倒胡两入口默认关闭错误「字牌当花」补花；买马结算字段不「已生效」；会话累计无本地持久 API。契约单测断言上述不做项。

## Changes

| 区域 | 内容 |
|------|------|
| `src/majiang/core/tuidaohu-non-goals.ts` | 两入口 preset、买马/持久累计硬不做常量 |
| `src/majiang/core/game.ts` | `enableHonorAsFlower` 默认 false；`applyTuidaohuRules` |
| `src/majiang/ui/game-event-handler.ts` | `handleHuaPai` 受 `enableHonorAsFlower` 门控 |
| `src/majiang/core/index.ts` | 导出 non-goals |
| `tests/majiang/tuidaohu-non-goals.test.ts` | R-04 / F-15 契约单测（6 条） |

## Acceptance

- [x] 推倒胡两入口默认不走风/箭当花补花
- [x] 无买马结算字段「已生效」；无本地持久会话分 API
- [x] 单测或契约断言上述不做项

## Tests

`npm run test:unit` — 3377 passing（含 R-04/F-15 共 6 条）

```
R-04 / F-15 硬不做护栏 + 关错误字牌当花
  ✔ 推倒胡两入口默认 enableHonorAsFlower=false
  ✔ Game 默认不走风/箭当花；apply 两入口后仍关闭
  ✔ 默认关闭时 handleHuaPai 不把风/箭写入 flowerTiles
  ✔ 无鬼入口同样不走字牌当花补花
  ✔ 结算无买马字段「已生效」
  ✔ 无本地持久会话分 API
```

## Self-review

- `handleHuaPai` 本就几乎无调用方；门控后默认路径安全。显式 `setEnableHonorAsFlower(true)` 仍可走旧错误路径，供遗留/二期对照，推倒胡入口不会打开。
- 买马/持久累计仅为合同常量护栏，未实现假结算字段或假 persist API（符合「不接线」）。
- 会话内存累计（F-08/F-25）仍属后续产品波次，本任务未搭 UI。
- 未改 `node_modules` / 无关 docs。

## Commit

见本任务提交（中文 message）；**未 push**（任务合同优先于本仓「提交后推送」覆盖）。
