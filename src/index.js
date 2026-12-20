import path from 'node:path'
import { createLogger, registerCommand, registerTool, workspacePath } from './kit/host.js'
import { JsonStore } from './kit/store.js'
import { listSessions, readSessionEvents } from './kit/sessionlog.js'
import { estimateTokens, formatDuration, formatNumber, renderSummary, summarizeLedger, summarizeSession } from './core/timer.js'

export const name = 'dsh-session-timer'
export const inject = ['commands', 'tools']

function ledgerFile(workspace, sessionId) {
  return path.join(workspace, '.dsh', 'session-timer', `${String(sessionId || 'default').replace(/[^\w.-]/g, '_')}.json`)
}

async function loadLedger(workspace, sessionId) {
  const store = new JsonStore(ledgerFile(workspace, sessionId), { sessionId: String(sessionId || 'default'), entries: [] })
  const data = await store.load()
  if (!Array.isArray(data.entries)) data.entries = []
  return { store, data }
}

export function apply(ctx) {
  const log = createLogger(ctx, name)
  const disposers = []

  disposers.push(
    registerTool(ctx, {
      name: 'session_timer_log',
      description:
        'Record one turn in the current session ledger: role (user/assistant/turn) plus text. Timestamp is taken automatically; tokens are estimated (CJK×0.6 + ASCII/4). Call after each message to keep live timing.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['role', 'text'],
        properties: {
          role: { type: 'string', enum: ['user', 'assistant', 'turn'], description: 'What happened: user message, assistant message or a turn boundary' },
          text: { type: 'string', description: 'Message text (empty for turn)' },
          session_id: { type: 'string', description: 'Ledger name (default "default")' },
        },
      },
      async execute(args, exec) {
        const ws = workspacePath(exec)
        const { store, data } = await loadLedger(ws, args.session_id)
        const role = ['user', 'assistant', 'turn'].includes(args.role) ? args.role : 'user'
        data.entries.push({ role, text: String(args.text ?? ''), ts: Date.now() })
        await store.save(data)
        const s = summarizeLedger(data.entries)
        return `Logged ${role} (${estimateTokens(args.text)} est. tokens). Session now: ${formatDuration(s.durationMs)} · ${s.turns} turns · ${formatNumber(s.tokens.total)} tokens`
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'session_timer_report',
      description:
        'Report elapsed time, estimated or real token usage (input/output), message and turn counts, average time per turn, and warn when tokens exceed the threshold (default 100000).',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          session_id: { type: 'string', description: 'Ledger name (default "default")' },
          threshold: { type: 'number', description: 'Token warning threshold (default 100000)' },
        },
      },
      async execute(args, exec) {
        const ws = workspacePath(exec)
        const { data } = await loadLedger(ws, args.session_id)
        if (!data.entries.length) return 'No entries yet. Use session_timer_log to record turns, or session_timer_scan to inspect completed sessions.'
        return renderSummary(`Session timer: ${args.session_id || 'default'}`, summarizeLedger(data.entries, { threshold: args.threshold }))
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'session_timer_reset',
      description: 'Clear the live session timer ledger.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: { session_id: { type: 'string', description: 'Ledger name (default "default")' } },
      },
      async execute(args, exec) {
        const { store, data } = await loadLedger(workspacePath(exec), args.session_id)
        data.entries = []
        await store.save(data)
        return `Timer reset for ${args.session_id || 'default'}.`
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'session_timer_scan',
      description:
        'Scan saved DSH session logs under $DSH_HOME/sessions and report duration, turns, token usage and threshold warnings for the most recent sessions.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          limit: { type: 'number', description: 'How many sessions to scan (default 5, max 30)' },
          threshold: { type: 'number', description: 'Token warning threshold (default 100000)' },
        },
      },
      async execute(args) {
        const limit = Math.max(1, Math.min(30, Number(args.limit ?? 5)))
        const sessions = await listSessions(process.env, { limit })
        if (!sessions.length) return 'No session logs found under $DSH_HOME/sessions.'
        const blocks = []
        for (const s of sessions.slice(0, limit)) {
          try {
            const events = await readSessionEvents(s.file)
            const summary = summarizeSession(events, { threshold: args.threshold })
            blocks.push(`### ${s.id} (${new Date(s.mtime).toISOString().slice(0, 16).replace('T', ' ')})\n` + renderSummary('', summary).replace(/^## \n\n/, ''))
          } catch (error) {
            blocks.push(`### ${s.id}\n(could not read: ${error.message})`)
          }
        }
        log.info(`session_timer_scan scanned ${Math.min(sessions.length, limit)} session(s)`)
        return blocks.join('\n\n')
      },
    }),
  )

  disposers.push(
    registerCommand(ctx, {
      name: 'timer',
      description: 'Session timer: /timer [log user|assistant <text> | report [threshold] | reset | scan [n]]',
      input: '[log <role> <text>|report|reset|scan]',
      handler: async (raw, invocation) => {
        const inv = typeof raw === 'string' ? invocation ?? {} : raw ?? {}
        const ws = workspacePath(inv)
        const text = String(typeof raw === 'string' ? raw : raw?.rawInput ?? '').trim()
        const [cmd = 'report', ...rest] = text.split(/\s+/)
        if (cmd === 'log') {
          const role = rest[0]
          const body = text.slice(cmd.length + (role ? role.length : 0) + 2).trim()
          const { store, data } = await loadLedger(ws, 'default')
          data.entries.push({ role: role === 'assistant' ? 'assistant' : role === 'turn' ? 'turn' : 'user', text: body, ts: Date.now() })
          await store.save(data)
          return `Logged. ${data.entries.length} entries.`
        }
        if (cmd === 'reset') {
          const { store, data } = await loadLedger(ws, 'default')
          data.entries = []
          await store.save(data)
          return 'Timer reset.'
        }
        if (cmd === 'scan') {
          const sessions = await listSessions(process.env, { limit: Number(rest[0]) || 5 })
          if (!sessions.length) return 'No session logs found.'
          const lines = []
          for (const s of sessions) {
            const events = await readSessionEvents(s.file)
            const sum = summarizeSession(events)
            lines.push(`- ${s.id}: ${formatDuration(sum.durationMs)} · ${sum.turns} turns · ${formatNumber(sum.tokens.total)} tokens${sum.overThreshold ? ' ⚠️' : ''}`)
          }
          return lines.join('\n')
        }
        const { data } = await loadLedger(ws, 'default')
        if (!data.entries.length) return 'No entries yet. Try: /timer log user 帮我写周报'
        return renderSummary('Session timer', summarizeLedger(data.entries, { threshold: Number(rest[0]) || undefined }))
      },
    }),
  )

  return () => {
    for (const dispose of disposers) {
      try {
        dispose?.()
      } catch {
        // best effort
      }
    }
  }
}