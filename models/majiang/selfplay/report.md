# 麻将 P1 自我对弈调参报告

- 开始：2026-12-24T13:23:04.003Z
- 结束：2026-12-24T13:36:36.774Z
- 停止原因：连续 20 个挑战者落选
- 评测挑战者：34 个；晋级：0 次
- 打法无变化的挑战者：14 个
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
| 0 | — | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 39.38%（36.46% ~ 42.30%，1000 局 / 250 种子） |

## 全部挑战者

| 序号 | 参数 | 对 3 个冠军 | 闸门 | 结果 |
|---|---|---|---|---|
| 1 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=3 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 2 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 3 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=3 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 4 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=3 dangerHonor=2 dangerSuit=2 ukeireTolerance=0 | 25.08%（24.08% ~ 26.07%，3000 局 / 750 种子） | — | 落选 |
| 5 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=0 dangerSuit=2 ukeireTolerance=1 | 25.23%（24.71% ~ 25.75%，3000 局 / 750 种子） | — | 落选 |
| 6 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=1 ukeireTolerance=0 | 24.56%（23.54% ~ 25.57%，3000 局 / 750 种子） | — | 落选 |
| 7 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=1 | 25.14%（24.66% ~ 25.62%，3000 局 / 750 种子） | — | 落选 |
| 8 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=1 | 24.77%（24.27% ~ 25.26%，3000 局 / 750 种子） | — | 落选 |
| 9 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=2 ukeireTolerance=0 | 24.25%（23.27% ~ 25.23%，3000 局 / 750 种子） | — | 落选 |
| 10 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=3 dangerHonor=1 dangerSuit=2 ukeireTolerance=1 | 25.13%（24.69% ~ 25.58%，3000 局 / 750 种子） | — | 落选 |
| 11 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=1 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 12 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=1 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 13 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=0 dangerSuit=2 ukeireTolerance=0 | 25.07%（24.88% ~ 25.25%，3000 局 / 750 种子） | — | 落选 |
| 14 | defenseTilesLeftMax=20 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 15 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 16 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=3 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 17 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=1 | 25.20%（24.77% ~ 25.63%，3000 局 / 750 种子） | — | 落选 |
| 18 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=2 ukeireTolerance=0 | 23.05%（21.28% ~ 24.81%，1000 局 / 250 种子） | — | 落选 |
| 19 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 20 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=3 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 21 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=3 dangerHonor=1 dangerSuit=1 ukeireTolerance=0 | 23.71%（22.69% ~ 24.73%，3000 局 / 750 种子） | — | 落选 |
| 22 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=2 ukeireTolerance=1 | 25.07%（23.98% ~ 26.15%，3000 局 / 750 种子） | — | 落选 |
| 23 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=1 ukeireTolerance=0 | 24.80%（23.83% ~ 25.77%，3000 局 / 750 种子） | — | 落选 |
| 24 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=1 | 25.10%（24.65% ~ 25.55%，3000 局 / 750 种子） | — | 落选 |
| 25 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=0 dangerSuit=2 ukeireTolerance=0 | 24.83%（24.64% ~ 25.03%，3000 局 / 750 种子） | — | 落选 |
| 26 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=3 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 27 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=2 dangerHonor=2 dangerSuit=2 ukeireTolerance=0 | 24.50%（23.53% ~ 25.47%，3000 局 / 750 种子） | — | 落选 |
| 28 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=1 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 29 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=2 defenseOwnShantenMin=1 dangerHonor=2 dangerSuit=2 ukeireTolerance=0 | 23.82%（22.81% ~ 24.84%，3000 局 / 750 种子） | — | 落选 |
| 30 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 31 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=3 defenseOwnShantenMin=2 dangerHonor=0 dangerSuit=2 ukeireTolerance=0 | 25.00%（24.81% ~ 25.19%，3000 局 / 750 种子） | — | 落选 |
| 32 | defenseTilesLeftMax=28 defenseOpponentMeldsMin=2 defenseOwnShantenMin=3 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.00%（25.00% ~ 25.00%，1000 局 / 250 种子） | — | 无变化 |
| 33 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=2 dangerHonor=1 dangerSuit=1 ukeireTolerance=0 | 25.67%（24.62% ~ 26.71%，3000 局 / 750 种子） | — | 落选 |
| 34 | defenseTilesLeftMax=24 defenseOpponentMeldsMin=1 defenseOwnShantenMin=1 dangerHonor=1 dangerSuit=2 ukeireTolerance=0 | 25.01%（24.99% ~ 25.02%，3000 局 / 750 种子） | — | 落选 |

> 只调现有规则的权重，有天花板；突破需要蒙特卡洛或神经网络，另立设计。自动化通过 ≠ 人工验收通过。
