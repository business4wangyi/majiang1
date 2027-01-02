# 长评测事件监控

> **E0** — 用户明示训练、自博弈、综合评测或长评测时，开工前 **MUST Read** 本规则。  
> 设计正文：`docs/superpowers/specs/2027-01-02-long-eval-event-monitor-design.md`。

1. **开跑先给路径**：立刻运行  
   `bash scripts/majiang/eval-event-watch.sh --dir DIR --label LABEL [--next-label NEXT]`  
   把打印出的进度 / 心跳 / 结果 / 结束标记**绝对路径**告诉用户，方便自己打开查看。
2. **不要定期报进度**：禁止再挂 5 分钟或 10 分钟聊天心跳。进度细节让用户按路径自己看。
3. **只在事件醒来**：监视脚本每次最多输出一行 `AGENT_LOOP_WAKE_eval_event` 后退出。只处理：整轮结束、进程中断、心跳卡住、非进度报错、阶段切换。
4. **换阶段继续盯**：先打印新阶段绝对路径，再用新 `--label` 重挂监视。整轮结束后停止监视，用中文汇报结果。
5. **禁止**：不打印绝对路径就开跑；把 `进度:` 行当报错；心跳文件还不存在就判卡住。

自检：`bash scripts/majiang/eval-event-watch-selfcheck.sh`。不把真实 1 万局当作本规则的验收。
