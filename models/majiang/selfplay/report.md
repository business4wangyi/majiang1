# 麻将 P1 自我对弈调参报告

- 开始：2026-12-24T14:11:27.399Z
- 结束：2026-12-24T14:24:09.078Z
- 停止原因：连续 20 个挑战者落选
- 评测挑战者：29 个；晋级：0 次
- 打法无变化的挑战者：9 个
- 已写回游戏默认参数：否（冠军即第 0 代）

## 最终对比（同一组新种子）

| 对局 | 胜局占比（95% 置信区间） |
|---|---|
| 最终冠军 对 3 个旧版 AI | 44.63%（41.47% ~ 47.79%，1000 局 / 250 种子） |
| 第 0 代 对 3 个旧版 AI | 44.63%（41.47% ~ 47.79%，1000 局 / 250 种子） |
| 最终冠军 对 3 个第 0 代 | 冠军即第 0 代，未比 |

## 每代冠军

| 代 | 来自挑战者 | 参数 | 闸门：对 3 个旧版 AI |
|---|---|---|---|
| 0 | — | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 39.38%（36.46% ~ 42.30%，1000 局 / 250 种子） |

## 全部挑战者

| 序号 | 参数 | 对 3 个冠军 | 闸门 | 结果 |
|---|---|---|---|---|
| 1 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=3 ukeireTolerance=0 defenseDangerWeight=0 | 24.73%（24.11% ~ 25.35%，3000 局 / 750 种子） | — | 落选 |
| 2 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 3 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 24.50%（23.50% ~ 25.50%，3000 局 / 750 种子） | — | 落选 |
| 4 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=3 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 24.27%（23.09% ~ 25.44%，3000 局 / 750 种子） | — | 落选 |
| 5 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=1 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=1 | 24.47%（23.59% ~ 25.36%，3000 局 / 750 种子） | — | 落选 |
| 6 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=1 ukeireTolerance=0 defenseDangerWeight=0 | 24.21%（23.07% ~ 25.34%，3000 局 / 750 种子） | — | 落选 |
| 7 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=1 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 8 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=1 defenseDangerWeight=0 | 24.77%（24.27% ~ 25.26%，3000 局 / 750 种子） | — | 落选 |
| 9 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=3 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 24.88%（23.87% ~ 25.90%，3000 局 / 750 种子） | — | 落选 |
| 10 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=1 | 24.63%（23.64% ~ 25.63%，3000 局 / 750 种子） | — | 落选 |
| 11 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=0 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 24.97%（24.77% ~ 25.16%，3000 局 / 750 种子） | — | 落选 |
| 12 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=1 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 13 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=1 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.09%（24.17% ~ 26.01%，3000 局 / 750 种子） | — | 落选 |
| 14 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 15 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=1 defenseDangerWeight=0 | 24.73%（24.33% ~ 25.14%，3000 局 / 750 种子） | — | 落选 |
| 16 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=3 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 17 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=1 defenseDangerWeight=0 | 25.20%（24.77% ~ 25.63%，3000 局 / 750 种子） | — | 落选 |
| 18 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=1 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 19 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=1 dangerHonor=1 dangerSuit=3 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.08%（24.07% ~ 26.08%，3000 局 / 750 种子） | — | 落选 |
| 20 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=1 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 21 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=3 dangerMiddle=2 ukeireTolerance=1 defenseDangerWeight=0 | 24.88%（23.82% ~ 25.95%，3000 局 / 750 种子） | — | 落选 |
| 22 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=1 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 23 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=3 dangerHonor=1 dangerSuit=2 dangerMiddle=1 ukeireTolerance=0 defenseDangerWeight=0 | 24.93%（23.77% ~ 26.10%，3000 局 / 750 种子） | — | 落选 |
| 24 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=3 ukeireTolerance=0 defenseDangerWeight=1 | 24.76%（24.06% ~ 25.46%，3000 局 / 750 种子） | — | 落选 |
| 25 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=3 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=1 | 23.10%（21.42% ~ 24.78%，1000 局 / 250 种子） | — | 落选 |
| 26 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=1 defenseDangerWeight=0 | 25.37%（24.87% ~ 25.86%，3000 局 / 750 种子） | — | 落选 |
| 27 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=1 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=0 | 25.53%（24.60% ~ 26.46%，3000 局 / 750 种子） | — | 落选 |
| 28 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=2 ukeireTolerance=0 defenseDangerWeight=1 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 29 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 dangerMiddle=3 ukeireTolerance=0 defenseDangerWeight=0 | 24.73%（24.02% ~ 25.44%，3000 局 / 750 种子） | — | 落选 |

> 只调现有规则的权重，有天花板；突破需要蒙特卡洛或神经网络，另立设计。自动化通过 ≠ 人工验收通过。
