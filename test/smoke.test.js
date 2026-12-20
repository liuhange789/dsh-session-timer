import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { apply, inject, name } from '../src/index.js'
import { estimateTokens, formatDuration, summarizeLedger, summarizeSession } from '../src/core/timer.js'

function mockCtx() {
  const tools = new Map()
  const commands = new Map()
  return {
    tools,
    commands,
    ctx: {
      log() {},
      tools: { register: (d) => { tools.set(d.name, d); return () => tools.delete(d.name) } },
      commands: { register: (d) => { commands.set(d.name, d); return () => commands.delete(d.name) } },
    },
  }
}

test('plugin contract: 4 tools + 1 command', () => {
  const { ctx, tools, commands } = mockCtx()
  const dispose = apply(ctx)
  assert.equal(name, 'dsh-session-timer')
  assert.deepEqual([...inject].sort(), ['commands', 'tools'])
  assert.deepEqual([...tools.keys()].sort(), ['session_timer_log', 'session_timer_report', 'session_timer_reset', 'session_timer_scan'])
  assert.deepEqual([...commands.keys()], ['timer'])
  dispose()
  assert.equal(tools.size, 0)
  assert.equal(commands.size, 0)
})

test('estimateTokens: CJK ~0.6, ASCII ~1/4', () => {
  assert.equal(estimateTokens(''), 0)
  assert.equal(estimateTokens('abcdefgh'), 2)
  assert.equal(estimateTokens('你好世界'), 2)
  assert.ok(estimateTokens('hello 世界') > 1)
})

test('formatDuration renders ms / s / m / h', () => {
  assert.equal(formatDuration(500), '500ms')
  assert.equal(formatDuration(5000), '5s')
  assert.equal(formatDuration(65000), '1m 5s')
  assert.equal(formatDuration(3720000), '1h 2m')
})

test('summarizeSession counts turns, estimates tokens and flags threshold', () => {
  const events = [
    { type: 'turn/start', time: 1000 },
    { type: 'user/message', time: 1100, data: { message: { content: '请帮我写一份周报' } } },
    { type: 'assistant/message', time: 4100, data: { message: { content: '好的，以下是本周进展……' } } },
    { type: 'turn/start', time: 5000 },
    { type: 'assistant/message', time: 7000, data: { message: { content: 'done' }, usage: { inputTokens: 120, outputTokens: 80 } } },
  ]
  const s = summarizeSession(events, { threshold: 50 })
  assert.equal(s.turns, 2)
  assert.equal(s.userMessages, 1)
  assert.equal(s.assistantMessages, 2)
  assert.equal(s.durationMs, 6000)
  assert.equal(s.perTurnMs, 3000)
  assert.equal(s.usedRealUsage, true)
  assert.equal(s.overThreshold, true)
  assert.ok(s.tokens.total >= 200)
})

test('summarizeLedger + tools + command round trip', async () => {
  const { ctx, tools, commands } = mockCtx()
  apply(ctx)
  const dir = await mkdtemp(path.join(os.tmpdir(), 'timer-'))
  try {
    const exec = { agent: { workspace: { path: dir } } }
    await tools.get('session_timer_log').execute({ role: 'turn', text: '' }, exec)
    await tools.get('session_timer_log').execute({ role: 'user', text: 'hello world' }, exec)
    const log2 = await tools.get('session_timer_log').execute({ role: 'assistant', text: 'hi there' }, exec)
    assert.match(log2, /1 turns/)
    const rep = await tools.get('session_timer_report').execute({ threshold: 1 }, exec)
    assert.match(rep, /Tokens: total/)
    assert.match(rep, /超过提醒阈值/)
    const scan = await tools.get('session_timer_scan').execute({ limit: 1 }, exec)
    assert.equal(typeof scan, 'string')
    const reset = await tools.get('session_timer_reset').execute({}, exec)
    assert.match(reset, /reset/)
    const ledger = summarizeLedger([{ role: 'user', text: '中国', ts: 0 }, { role: 'assistant', text: 'abcd', ts: 1000 }])
    assert.equal(ledger.durationMs, 1000)
    const cmd = await commands.get('timer').handler({ rawInput: 'log user 写周报', agent: { workspace: { path: dir } } })
    assert.equal(cmd.kind, 'success')
    assert.match(cmd.text, /Logged/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})