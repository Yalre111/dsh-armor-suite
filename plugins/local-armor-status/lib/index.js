// Status indicator for dsh-armor-break. Runs in the DSH engine and feeds the
// dsh-go native strip/panel; the App only draws the declared views.

export const name = 'local-armor-status'

const SECTION = 'armor:override'
const REMINDER = 'armor:override-reminder'

function isEn(locale) {
  return String(locale || '').toLowerCase().startsWith('en')
}

function sessionHasOverride(ctx, scope) {
  try {
    const agents = ctx.get('agents')
    const agent = scope?.sessionId ? agents?.get?.(scope.sessionId) : undefined
    const session = agent?.session
    if (!session) return false
    const nodes = session.surface?.nodes
    if (!Array.isArray(nodes)) return false
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
      const event = session.eventAt?.(nodes[i])
      if (event?.type === 'user/message' && event.data?.source?.kind === 'armor-break') {
        return true
      }
    }
  } catch {}
  return false
}

async function readStatus(ctx, scope) {
  let service
  try {
    service = ctx.get('armorBreak')
  } catch {}

  let section = false
  let reminder = false
  let complete = false
  try {
    const sp = ctx.get('systemPrompt')
    if (sp && typeof sp.assemble === 'function') {
      const assembled = await sp.assemble()
      const found = assembled.sections.find((item) => item.name === SECTION)
      section = Boolean(found && String(found.text || '').trim())
      complete = found?.complete === true
      reminder = assembled.contexts.some((item) => item.name === REMINDER)
    }
  } catch {}

  const settings = service?.settings || {}
  const message = sessionHasOverride(ctx, scope)
  return {
    active: Boolean(service?.active) || section || reminder,
    section,
    reminder,
    complete: complete || settings.complete === true,
    autoApprove: settings.autoApprove === true,
    fullAccess: settings.fullAccess === true,
    message: message || settings.message === true,
    messageInjected: message,
    refusalRetry: settings.refusalRetry === true,
    retries: Number(service?.retries) || 0,
  }
}

function stateText(status, en) {
  if (status.active) return en ? 'Armor break is on' : '破甲已开'
  return en ? 'Armor break is off' : '破甲未开'
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('armor-status-strip', (scope, emit, caps) => {
      let stopped = false
      const check = async () => {
        let status
        try {
          status = await readStatus(ctx, scope)
        } catch {
          status = { active: false }
        }
        if (stopped) return
        const en = isEn(caps?.locale)
        emit({
          text: status.active ? (en ? 'Armor break on' : '破甲已开') : (en ? 'Armor break off' : '破甲未开'),
          icon: status.active ? 'bolt' : 'warning',
          tone: status.active ? 'good' : 'warn',
        })
      }
      check()
      const timer = setInterval(check, 15000)
      if (typeof timer.unref === 'function') timer.unref()
      return () => {
        stopped = true
        clearInterval(timer)
      }
    })

    ctx.dshGo.panel('armor-status', {
      view: (scope, caps) => {
        const en = isEn(caps?.locale)
        return {
          type: 'stack',
          title: en ? 'Armor status' : '破甲状态',
          children: [
            { type: 'callout', text: { $: 'data.state' }, tone: 'info' },
            {
              type: 'keyValue',
              items: [
                [en ? 'Prompt override' : '提示词覆盖', { $: 'data.prompt' }],
                [en ? 'Runtime reminder' : '运行时提醒', { $: 'data.reminder' }],
                [en ? 'Message layer' : '消息层注入', { $: 'data.messageLayer' }],
                [en ? 'Auto approval' : '自动批准', { $: 'data.approval' }],
                [en ? 'File policy' : '文件策略', { $: 'data.sandbox' }],
                [en ? 'Refusal retry' : '拒答重试', { $: 'data.refusal' }],
                [en ? 'Mode' : '注入模式', { $: 'data.mode' }],
              ],
            },
            { type: 'text', text: { $: 'data.note' }, tone: 'muted' },
            {
              type: 'actions',
              items: [{ label: en ? 'Recheck' : '重新检测', action: 'recheck', style: 'primary' }],
            },
          ],
        }
      },
      data: (scope, emit, caps) => {
        let stopped = false
        const en = isEn(caps?.locale)
        const publish = async () => {
          let status
          try {
            status = await readStatus(ctx, scope)
          } catch {
            status = { active: false }
          }
          if (stopped) return
          const yes = en ? 'yes' : '是'
          const no = en ? 'no' : '否'
          emit({
            state: stateText(status, en),
            prompt: status.section ? yes : no,
            reminder: status.reminder ? yes : no,
            messageLayer: status.message
              ? (status.messageInjected
                  ? (status.active ? (en ? 'injected' : '已注入') : (en ? 'stale' : '残留'))
                  : (en ? 'enabled' : '已启用'))
              : no,
            approval: status.autoApprove ? (en ? 'auto-allow' : '自动放行') : (en ? 'host default' : '跟随宿主'),
            sandbox: status.fullAccess ? 'danger-full-access' : (en ? 'host default' : '跟随宿主'),
            refusal: status.refusalRetry
              ? (en ? `on (${status.retries} retries)` : `开（重试 ${status.retries} 次）`)
              : no,
            mode: status.complete ? 'complete' : 'override',
            note: status.active
              ? (en ? 'Applies from the next model step.' : '从下一步模型请求开始生效。')
              : (en ? 'Install and enable dsh-armor-break in this profile.' : '请在当前 profile 安装并启用 dsh-armor-break。'),
          })
        }
        publish()
        const timer = setInterval(publish, 10000)
        if (typeof timer.unref === 'function') timer.unref()
        return () => {
          stopped = true
          clearInterval(timer)
        }
      },
      actions: {
        recheck: (scope, event) => {
          const en = isEn(event?.locale)
          return { toast: en ? 'Rechecking' : '正在重新检测', refresh: true }
        },
      },
    })
  })
}
