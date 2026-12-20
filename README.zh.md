# 会话计时与 Token 监控 — 这次会话用了多久、烧了多少 Token？

零配置 · 零密钥 · 离线可用 · 零依赖

- 已用时间、轮次、消息数、输入/输出 Token、平均每轮耗时，一屏看全
- 事件里有真实 `usage` 就用真实值，否则用中英文感知的估算（CJK×0.6 + ASCII/4）
- 超过阈值（默认 10 万 Token）自动提醒
- `session_timer_scan` 汇总 `$DSH_HOME/sessions` 下最近的会话日志

DSH ≥ 0.2.0 · 任意模型 · 离线可用 · MIT

## 安装

```bash
dsh plugin --profile web add @liuhange/dsh-session-timer
```

然后问“这次会话用了多少 Token”，或输入：

```text
/timer scan 5
/timer log user 帮我写一份周报
/timer report 100000
```

## 工具与命令

| 工具 | 作用 |
| --- | --- |
| `session_timer_log` | 记录一轮（user / assistant / turn），自动打时间戳 |
| `session_timer_report` | 用时、Token、轮次、每轮平均耗时、阈值提醒 |
| `session_timer_reset` | 清空实时账本 |
| `session_timer_scan` | 汇总最近的 DSH 会话日志 |
| `/timer [log <角色> <文本>\|report [阈值]\|reset\|scan [条数]]` | 命令行入口 |

## 说明

- `dsh` >= 0.2.2-rc.5 < 0.3.0，Node >= 20，MIT；零依赖、不联网，账本存在 `<工作区>/.dsh/session-timer/`
- 没有真实 `usage` 时 Token 为估算值（典型误差 ±20%），会明确标注 `estimated`，真实值标注 `from real usage`

---

如果它帮你看清了 Token 花在哪，欢迎在 [github.com/liuhange789/dsh-session-timer](https://github.com/liuhange789/dsh-session-timer) 点一个 ⭐。

[English](./README.md)