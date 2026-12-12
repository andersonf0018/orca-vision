/** Turns a spoken sentence into an intent. Pure functions, no I/O. */
import type { Locale } from './locales'

export type Bot = { id: string; name: string; specialty?: string; paused?: boolean; aliases: string[] }
export type MsgType = 'question' | 'handoff'
export type Intent =
  | { kind: 'send'; targets: Bot[]; body: string; type: MsgType }
  | { kind: 'need_target'; body: string; type: MsgType }
  | { kind: 'target_only'; targets: Bot[] }
  | { kind: 'status'; targets: Bot[] }
  | { kind: 'needs' | 'list' | 'help' | 'repeat' | 'confirm' | 'cancel' | 'empty' }

export function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Ways a bot name may come out of speech recognition: "acme-bot" -> "acme bot", "acme"; "abc" -> "a b c". */
export function aliasesFor(name: string, L: Locale, extra: string[] = []): string[] {
  const full = norm(name).replace(/-/g, ' ')
  const short = full.replace(/\s*bot$/, '').trim() || full
  const set = new Set<string>([short, full, ...extra.map(norm)])
  if (/^[a-z]{2,4}$/.test(short)) {
    set.add(short.split('').join(' '))
    if (L.letters) set.add(short.split('').map(c => L.letters![c]).join(' '))
  }
  return [...set].filter(Boolean)
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
// Short names must match exactly; longer ones tolerate recognition slips.
const tolerance = (alias: string) => alias.replace(/ /g, '').length <= 3 ? 0 : alias.length <= 6 ? 1 : 2

function matchBots(tokens: string[], from: number, bots: Bot[], L: Locale): { targets: Bot[]; used: number } | null {
  if (L.all.includes(tokens[from])) {
    let j = from + 1
    while (L.allSkip.includes(tokens[j])) j++
    return { targets: bots.filter(b => !b.paused), used: tokens[j]?.startsWith('bot') ? j + 1 - from : 1 }
  }
  let best: { bot: Bot; used: number; dist: number } | null = null
  for (const bot of bots) for (const alias of bot.aliases) {
    const n = alias.split(' ').length
    if (from + n > tokens.length) continue
    const dist = lev(tokens.slice(from, from + n).join(' '), alias)
    if (dist <= tolerance(alias) && (!best || dist < best.dist || (dist === best.dist && n > best.used))) best = { bot, used: n, dist }
  }
  return best ? { targets: [best.bot], used: best.used } : null
}

export function parse(text: string, hasPending: boolean, bots: Bot[], L: Locale): Intent {
  const original = text.trim().split(/\s+/).filter(Boolean)
  const tokens = original.map(norm)
  const flat = tokens.join(' ').replace(/\s+/g, ' ').trim()
  if (!flat) return { kind: 'empty' }

  if (hasPending) {
    if (L.re.confirm.test(flat)) return { kind: 'confirm' }
    if (L.re.cancel.test(flat)) return { kind: 'cancel' }
  }
  if (L.re.help.test(flat)) return { kind: 'help' }
  if (L.re.repeat.test(flat)) return { kind: 'repeat' }
  if (L.re.needs.test(flat)) return { kind: 'needs' }
  if (L.re.list.test(flat)) return { kind: 'list' }
  if (L.re.status.test(flat)) {
    let i = 1
    while (i < tokens.length && (L.filler.includes(tokens[i]) || ['of', 'for', 'on'].includes(tokens[i])) && !matchBots(tokens, i, bots, L)) i++
    const m = i < tokens.length ? matchBots(tokens, i, bots, L) : null
    return { kind: 'status', targets: m?.targets ?? bots }
  }

  let i = 0, type: MsgType = 'handoff'
  while (i < tokens.length && L.filler.includes(tokens[i]) && !matchBots(tokens, i, bots, L)) { if (L.ask.includes(tokens[i])) type = 'question'; i++ }
  const m = i < tokens.length ? matchBots(tokens, i, bots, L) : null
  let rest = m ? i + m.used : 0
  if (!m) type = L.ask.includes(tokens[0]) ? 'question' : 'handoff'
  while (m && rest < tokens.length && L.afterName.includes(tokens[rest])) rest++
  const body = original.slice(rest).join(' ').replace(/^[\s,:;.-]+/, '').trim()
  if (body.endsWith('?')) type = 'question'
  if (m && !body) return { kind: 'target_only', targets: m.targets }
  if (m) return { kind: 'send', targets: m.targets, body, type }
  return { kind: 'need_target', body, type }
}
