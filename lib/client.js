// Generated from src/client.js by scripts/build.mjs; do not edit.
;(function () {
  const registry = window.__ModuleLoader__
  if (registry === undefined || typeof registry.load !== 'function') {
    console.error('@liuhange/dsh-session-timer: window.__ModuleLoader__ is unavailable')
    return
  }
  registry.load({
    id: '@liuhange/dsh-session-timer',
    factory: function (require) {
      var module = { exports: {} }
      var exports = module.exports
/**
 * Browser half: a live chip in the Session header showing how long this session
 * has been open and how many messages it already holds. The clock is local (it
 * starts when the plugin mounts), the message count reads the rendered chat, so
 * the reading never depends on host projections being present.
 */
const React = require('react')

const h = React.createElement
const TICK = 1000

const chipStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  height: '24px',
  padding: '0 8px',
  borderRadius: '6px',
  background: 'var(--dsw-alias-surface-2, rgba(127,127,127,0.12))',
  color: 'var(--dsw-alias-text-secondary, inherit)',
  fontSize: '12px',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  userSelect: 'none',
  cursor: 'default',
}

/** `59s` → `12:05` → `1:02:03`: compact, never zero-padded on hours. */
function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (value) => String(value).padStart(2, '0')
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`
  return minutes > 0 ? `${minutes}:${pad(seconds)}` : `${seconds}s`
}

/** Count rendered messages without assuming a specific message component. */
function countMessages() {
  const selectors = [
    '[data-slot="conversation.chat"] [data-message-role]',
    '[data-slot="conversation.chat"] [data-role="user"], [data-slot="conversation.chat"] [data-role="assistant"]',
    '[data-message-role]',
  ]
  for (const selector of selectors) {
    const found = document.querySelectorAll(selector)
    if (found.length > 0) return found.length
  }
  return 0
}

function SessionTimer() {
  const startedAt = React.useRef(Date.now())
  const [now, setNow] = React.useState(() => Date.now())
  const [messages, setMessages] = React.useState(() => countMessages())
  React.useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
      setMessages(countMessages())
    }, TICK)
    return () => clearInterval(timer)
  }, [])

  const elapsed = now - startedAt.current
  const label = `⏱ ${formatDuration(elapsed)}`
  const title = [
    `Session open ${formatDuration(elapsed)} (local clock, starts when the panel mounts)`,
    messages > 0 ? `${messages} message(s) rendered in this session` : 'Message count unavailable in this build',
    'Export it any time with /export docx',
  ].join('\n')

  return h('span', { title, style: chipStyle },
    label,
    messages > 0 ? h('span', { style: { opacity: 0.65 } }, ` · ${messages}`) : null)
}

module.exports = {
  name: 'session-timer',
  inject: ['slots'],
  internals: { formatDuration, countMessages },
  apply(ctx) {
    ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
      name: 'conversation.session.header.actions',
      id: 'session-timer',
      order: 6,
      inject: () => ({}),
    }, SessionTimer))
  },
}

      return module.exports
    },
  })
})()
