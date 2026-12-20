/** Heuristic token estimation and session event summarising. */

/** CJK chars ≈ 0.6 token each, ASCII ≈ 4 chars per token. */
export function estimateTokens(text) {
  const s = String(text ?? '')
  let cjk = 0
  let other = 0
  for (const ch of s) {
    const code = ch.codePointAt(0)
    if ((code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf) || (code >= 0x3040 && code <= 0x30ff) || (code >= 0xac00 && code <= 0xd7af)) cjk += 1
    else other += 1
  }
  return Math.max(0, Math.round(cjk * 0.6 + other / 4))
}

function timeOf(event) {
  const raw = event?.time ?? event?.data?.time ?? event?.timestamp ?? event?.at
  if (typeof raw === 'number') return raw
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw)
    if (!Number.isNaN(parsed)) return parsed
  }
  return null
}

export function textOf(message) {
  if (typeof message === 'string') return message
  if (Array.isArray(message)) return message.map(textOf).filter(Boolean).join('\n')
  if (message && typeof message === 'object') {
    if (typeof message.text === 'string') return message.text
    if (typeof message.content === 'string') return message.content
    if (message.content) return textOf(message.content)
    if (message.message?.content) return textOf(message.message.content)
  }
  return ''
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.round(Number(ms) || 0))
  if (total < 1000) return `${total}ms`
  const sec = Math.floor(total / 1000)
  if (sec < 60) return `${sec}s`
  const min = Math.floor(sec / 60)
  const rem = sec % 60
  if (min < 60) return `${min}m ${rem}s`
  const hours = Math.floor(min / 60)
  return `${hours}h ${min % 60}m`
}

export function formatNumber(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/**
 * Summarise DSH session events: active span (first → last timestamp), turns,
 * user/assistant message counts, token in/out (real usage when present, else
 * heuristic estimate), per-turn average and threshold warning.
 */
export function summarizeSession(events, options = {}) {
  const threshold = Number(options.threshold ?? 100000)
  const summary = {
    startedAt: null,
    endedAt: null,
    durationMs: 0,
    turns: 0,
    userMessages: 0,
    assistantMessages: 0,
    tokens: { input: 0, output: 0, estimated: 0, total: 0 },
    perTurnMs: 0,
    threshold,
    overThreshold: false,
    usedRealUsage: false,
  }
  let turnStarts = []
  for (const event of Array.isArray(events) ? events : []) {
    const type = String(event?.type ?? '')
    const at = timeOf(event)
    if (at !== null) {
      if (summary.startedAt === null || at < summary.startedAt) summary.startedAt = at
      if (summary.endedAt === null || at > summary.endedAt) summary.endedAt = at
    }
    const data = event?.data ?? {}
    if (type === 'turn/start') {
      summary.turns += 1
      if (at !== null) turnStarts.push(at)
    } else if (type === 'user/message' || (event?.role === 'user' && event?.text)) {
      const text = textOf(data.message ?? data.text ?? data) || (typeof event?.text === 'string' ? event.text : '')
      summary.userMessages += 1
      summary.tokens.input += estimateTokens(text)
      summary.tokens.estimated += estimateTokens(text)
    } else if (type === 'assistant/message' || (event?.role === 'assistant' && event?.text)) {
      const text = textOf(data.message ?? data.text ?? data) || (typeof event?.text === 'string' ? event.text : '')
      summary.assistantMessages += 1
      const usage = data.usage ?? data.message?.usage ?? {}
      const realIn = Number(usage.inputTokens ?? usage.input_tokens ?? usage.prompt_tokens ?? 0)
      const realOut = Number(usage.outputTokens ?? usage.output_tokens ?? usage.completion_tokens ?? 0)
      if (realIn || realOut) {
        summary.usedRealUsage = true
        summary.tokens.input += realIn
        summary.tokens.output += realOut
      } else {
        const est = estimateTokens(text)
        summary.tokens.output += est
        summary.tokens.estimated += est
      }
    }
  }
  if (summary.startedAt !== null && summary.endedAt !== null) summary.durationMs = Math.max(0, summary.endedAt - summary.startedAt)
  summary.tokens.total = summary.tokens.input + summary.tokens.output
  summary.perTurnMs = summary.turns > 0 ? Math.round(summary.durationMs / summary.turns) : 0
  summary.overThreshold = summary.tokens.total >= threshold
  return summary
}

/** Summarise a live ledger: entries of {role:'user'|'assistant', text, ts}. */
export function summarizeLedger(entries, options = {}) {
  const events = []
  for (const e of Array.isArray(entries) ? entries : []) {
    if (e.role === 'user') events.push({ type: 'user/message', time: e.ts, data: { text: e.text } })
    else if (e.role === 'assistant') events.push({ type: 'assistant/message', time: e.ts, data: { text: e.text } })
    else events.push({ type: 'turn/start', time: e.ts, data: {} })
  }
  return summarizeSession(events, options)
}

export function renderSummary(title, s) {
  const lines = [
    `## ${title}`,
    '',
    `- 用时 / elapsed: ${formatDuration(s.durationMs)} (${s.startedAt ? new Date(s.startedAt).toISOString() : '—'} → ${s.endedAt ? new Date(s.endedAt).toISOString() : '—'})`,
    `- 轮次 / turns: ${s.turns} · messages: user ${s.userMessages} / assistant ${s.assistantMessages}`,
    `- Tokens: total ${formatNumber(s.tokens.total)} (input ${formatNumber(s.tokens.input)} / output ${formatNumber(s.tokens.output)}${s.usedRealUsage ? ', from real usage' : ', estimated'})`,
    `- 平均每轮 / avg per turn: ${formatDuration(s.perTurnMs)}`,
  ]
  if (s.overThreshold) lines.push('', `> ⚠️ Token 消耗 ${formatNumber(s.tokens.total)} 已超过提醒阈值 ${formatNumber(s.threshold)}。`)
  else lines.push('', `Threshold ${formatNumber(s.threshold)}: OK`)
  return lines.join('\n')
}