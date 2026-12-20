# Session Timer — how long did this session take, and how many tokens did it burn?

No config. No API key. Offline. Zero dependencies.

- Elapsed time, turns, user/assistant messages, input/output tokens and average time per turn
- Uses real `usage` numbers from session events when present, otherwise a CJK-aware estimate (CJK×0.6 + ASCII/4)
- Warns when the session crosses your token threshold (default 100,000)
- `session_timer_scan` summarises your recent DSH session logs from `$DSH_HOME/sessions`

DSH ≥ 0.2.0 · any model · works offline

## Install

```bash
dsh plugin --profile web add @liuhange/dsh-session-timer
```

Then ask "how many tokens did this session use?" or run:

```text
/timer scan 5
/timer log user 帮我写一份周报
/timer report 100000
```

## Tools

| Tool | What it does |
| --- | --- |
| `session_timer_log` | record one turn (user / assistant / turn) with automatic timestamp |
| `session_timer_report` | elapsed time, tokens, turns, avg per turn, threshold warning |
| `session_timer_reset` | clear the live ledger |
| `session_timer_scan` | summarise the latest DSH session logs |

## Commands

| Command | What it does |
| --- | --- |
| `/timer [log <role> <text>\|report [threshold]\|reset\|scan [n]]` | everything above from the command line |

## Compatibility

- `dsh` >= 0.2.2-rc.5 < 0.3.0, Node >= 20, MIT
- Zero dependencies, no network; ledgers live in `<workspace>/.dsh/session-timer/`

## Limits

Token numbers without real `usage` are estimates (±20% typical), clearly labelled `estimated`; real values are labelled `from real usage`.

---

If Session Timer helped you see where your tokens go, a ⭐ on [github.com/liuhange789/dsh-session-timer](https://github.com/liuhange789/dsh-session-timer) helps others find it.

[中文说明](./README.zh.md)