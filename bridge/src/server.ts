#!/usr/bin/env bun
/**
 * orca-vision: talk to your Orca bots through Meta Ray-Ban glasses.
 *
 * Speaks the WebSocket protocol of the VisionClaude iOS app, so that app
 * connects here unchanged. Bots are discovered from `orca bot list`; nothing
 * about your bots is hard-coded.
 *
 * RUN IT INSIDE AN ORCA TERMINAL: `orca orchestration send` needs a sender
 * terminal (ORCA_TERMINAL_HANDLE). Alternative: set ORCA_SENDER_HANDLE.
 *
 *   bun src/server.ts                 start the bridge
 *   bun src/server.ts probe           print raw Orca CLI output (diagnostics)
 *   bun src/server.ts say "<phrase>"  show how a phrase is understood; sends nothing
 */
import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { homedir, networkInterfaces } from 'os'
import { join } from 'path'
import type { ServerWebSocket } from 'bun'
import { locales } from './locales'
import { aliasesFor, norm, parse, type Bot, type MsgType } from './parse'

// ── Config ───────────────────────────────────────────────────────────────────
const env = process.env
const PORT = Number(env.ORCA_VISION_PORT ?? 18790)
const ORCA = env.ORCA_BIN ?? 'orca'
const STATE_DIR = env.ORCA_VISION_HOME ?? join(homedir(), '.orca-vision')
const INBOX_DIR = join(STATE_DIR, 'inbox')
const SENDER = env.ORCA_SENDER_HANDLE ?? ''
const HAS_SENDER = !!(SENDER || env.ORCA_TERMINAL_HANDLE)
const CONFIRM = env.ORCA_VISION_CONFIRM !== 'off'
const CONFIRM_TTL_MS = 60_000
const MAX_SPOKEN = Number(env.ORCA_VISION_MAX_SPOKEN ?? 450)
const LANG = (env.ORCA_VISION_LANG ?? env.LANG ?? 'en').slice(0, 2).toLowerCase()
const L = locales[LANG] ?? locales.en
mkdirSync(INBOX_DIR, { recursive: true })

const log = (m: string) => console.error(`[orca-vision] ${m}`)

function loadOrCreateToken(): string {
  const f = join(STATE_DIR, 'token')
  try { const t = readFileSync(f, 'utf8').trim(); if (t.length >= 16) return t } catch {}
  const t = Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('')
  writeFileSync(f, t, { mode: 0o600 })
  return t
}
const TOKEN = env.ORCA_VISION_TOKEN ?? loadOrCreateToken()

/** Optional extra spoken names: <state dir>/aliases.json  {"<bot-name>": ["how speech writes it"]} */
function loadUserAliases(): Record<string, string[]> {
  try { return JSON.parse(readFileSync(join(STATE_DIR, 'aliases.json'), 'utf8')) } catch { return {} }
}

// ── Orca CLI ─────────────────────────────────────────────────────────────────
type OrcaResult = { ok: boolean; result?: any; error?: { code?: string; message?: string }; raw: string }

async function orca(args: string[], timeoutMs = 30_000): Promise<OrcaResult> {
  // No shell: spoken text is passed as an argument and never interpreted.
  let proc
  try { proc = Bun.spawn([ORCA, ...args], { stdout: 'pipe', stderr: 'pipe' }) }
  catch (e) { return { ok: false, error: { code: 'orca_not_found', message: String(e) }, raw: '' } }
  const timer = setTimeout(() => proc.kill(), timeoutMs)
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  await proc.exited
  clearTimeout(timer)
  const raw = out.trim() || err.trim()
  // The CLI may print JSON followed by an "error: ..." line; take the first object.
  const start = raw.indexOf('{')
  for (let end = raw.lastIndexOf('}'); start >= 0 && end > start; end = raw.lastIndexOf('}', end - 1)) {
    try { const j = JSON.parse(raw.slice(start, end + 1)); return { ok: j.ok === true, result: j.result, error: j.error, raw } } catch {}
  }
  return { ok: false, error: { code: 'unparseable', message: raw.slice(0, 300) || 'no output' }, raw }
}

let bots: Bot[] = []

async function refreshBots(): Promise<boolean> {
  const r = await orca(['bot', 'list', '--json'])
  if (!r.ok || !Array.isArray(r.result?.bots)) { log(`bot list failed: ${r.error?.code} ${r.error?.message ?? ''}`); return false }
  const extra = loadUserAliases()
  bots = r.result.bots.map((b: any) => ({ id: b.id, name: b.name, specialty: b.specialty, paused: b.paused, aliases: aliasesFor(b.name, L, extra[b.name]) }))
  return true
}

/** What we sent and are waiting on: message id -> the bot and the chat (orca_session_id:...) it landed in. */
const sent = new Map<string, { bot: Bot; chat: string }>()

async function sendToBot(bot: Bot, body: string, type: MsgType): Promise<OrcaResult> {
  // The id form stays valid when a bot is renamed. --full returns the stored message.
  const args = ['orchestration', 'send', '--to', `bot:${bot.id}`, '--type', type, '--subject', L.t.subject, '--body', body, '--json', '--full']
  if (SENDER) args.push('--from', SENDER)
  const r = await orca(args)
  const m = r.result?.message
  if (r.ok && typeof m?.id === 'string') sent.set(m.id, { bot, chat: String(m.to_handle ?? '') })
  return r
}

// ── Readers (shapes checked against Orca 1.4.302) ────────────────────────────
const clip = (s: string, n = MAX_SPOKEN) => { const t = s.replace(/[#*_`>]/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + L.t.cut : t }
const spoken = (b: Bot) => b.aliases[0] ?? b.name
const join2 = (xs: string[], word: string) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs.at(-1)}`
const names = (t: Bot[]) => t.length > 1 && t.length === bots.filter(b => !b.paused).length ? L.t.allBots : join2(t.map(spoken), L.t.and)

type Chat = { id: string; title: string; lastActivityAt: number; lastAsked?: string; lastSaid?: string; home: boolean; closed: boolean }

async function statusOf(bot: Bot): Promise<string> {
  const r = await orca(['bot', 'chats', '--bot', bot.name, '--json'])
  if (!r.ok || !Array.isArray(r.result?.chats)) return L.t.cantRead(spoken(bot), r.error?.code ?? 'error')
  const chats = (r.result.chats as Chat[]).slice().sort((a, b) => b.lastActivityAt - a.lastActivityAt)
  if (!chats.length) return L.t.noChats(spoken(bot))
  const latest = chats[0]
  return latest.lastSaid ? `${spoken(bot)}: ${clip(latest.lastSaid, 220)}` : L.t.chats(spoken(bot), chats.length, clip(latest.title, 80))
}

async function needsYou(): Promise<string> {
  const parts: string[] = []
  for (const bot of bots) {
    const r = await orca(['bot', 'item', 'list', '--status', 'needs-you', '--bot', bot.name, '--json'])
    if (!r.ok || !Array.isArray(r.result?.items)) return L.t.needsFail(r.error?.code ?? 'error')
    const items = r.result.items as { title?: string }[]
    if (items.length) parts.push(L.t.needsHas(spoken(bot), items.length, items.slice(0, 3).map(i => clip(i.title ?? '-', 80)).join('; ')))
  }
  return parts.length ? parts.join('. ') + '.' : L.t.nothingNeeds
}

// ── Voice session ────────────────────────────────────────────────────────────
type Pending = { targets: Bot[]; body: string; type: MsgType; at: number }
let pending: Pending | null = null
let awaitingTarget: { body: string; type: MsgType; at: number } | null = null
let lastReply = ''

async function dispatch(p: Pending): Promise<string> {
  const ok: Bot[] = [], bad: string[] = []
  for (const bot of p.targets) {
    const r = await sendToBot(bot, p.body, p.type)
    if (r.ok) ok.push(bot); else { bad.push(`${spoken(bot)} (${r.error?.code ?? 'error'})`); log(`send to ${bot.name} failed: ${r.raw.slice(0, 300)}`) }
  }
  return [ok.length ? L.t.sent(names(ok)) : '', bad.length ? L.t.failed(join2(bad, L.t.and)) : ''].filter(Boolean).join(' ')
}

export async function handleUtterance(text: string, imagePath?: string, dryRun = false): Promise<string> {
  const now = Date.now()
  if (pending && now - pending.at > CONFIRM_TTL_MS) pending = null
  if (awaitingTarget && now - awaitingTarget.at > CONFIRM_TTL_MS) awaitingTarget = null
  if (!bots.length && !(await refreshBots())) return L.t.noOrca

  let intent = parse(text, !!pending, bots, L)
  if (awaitingTarget && intent.kind === 'target_only') intent = { kind: 'send', targets: intent.targets, body: awaitingTarget.body, type: awaitingTarget.type }
  const options = () => join2([...bots.map(spoken), L.all[0]], L.t.or)

  switch (intent.kind) {
    case 'empty': return ''
    case 'help': return L.t.help(bots[0] ? spoken(bots[0]) : 'bot')
    case 'repeat': return lastReply || L.t.nothingSaid
    case 'list': await refreshBots(); return L.t.bots(bots.map(b => spoken(b) + (b.paused ? ` ${L.t.paused}` : '')).join(', '))
    case 'status': return (await Promise.all(intent.targets.map(statusOf))).join(' ')
    case 'needs': return needsYou()
    case 'cancel': pending = null; awaitingTarget = null; return L.t.cancelled
    case 'confirm': { const p = pending!; pending = null; return dryRun ? `[dry-run] -> ${names(p.targets)}` : dispatch(p) }
    case 'target_only': return L.t.whatToSay(names(intent.targets))
    case 'need_target': awaitingTarget = { body: intent.body, type: intent.type, at: now }; return L.t.whichBot(options())
    case 'send': {
      awaitingTarget = null
      if (intent.targets.length === 1 && intent.targets[0].paused) return L.t.isPaused(spoken(intent.targets[0]))
      const body = imagePath && L.re.image.test(norm(intent.body)) ? `${intent.body}\n\n${L.t.image(imagePath)}` : intent.body
      const p: Pending = { targets: intent.targets, body, type: intent.type, at: now }
      if (!HAS_SENDER && !dryRun) return L.t.needSender
      if (!CONFIRM) return dryRun ? `[dry-run] -> ${names(p.targets)}: ${p.body}` : dispatch(p)
      pending = p
      return L.t.confirm(p.type === 'question', names(p.targets), intent.body.replace(/[.?!\s]+$/, ''))
    }
  }
  return ''
}

// ── Server (VisionClaude app protocol) ───────────────────────────────────────
const clients = new Set<ServerWebSocket<unknown>>()
let seq = 0
function say(text: string) {
  if (!text) return
  lastReply = text
  const data = JSON.stringify({ type: 'reply', id: `ov${Date.now()}-${++seq}`, text })
  for (const ws of clients) if (ws.readyState === 1) ws.send(data)
  log(`-> ${text.slice(0, 120)}`)
}
const authed = (req: Request) => req.headers.get('authorization') === `Bearer ${TOKEN}` || new URL(req.url).searchParams.get('token') === TOKEN

// Answers come back as mail to the sender terminal, threaded on the message we sent.
type Mail = { id: string; from_handle: string; subject: string; body: string; type: string; thread_id: string | null }
// Orca's own notice when a bot's turn ends without `orchestration reply` (its answer is then only in its chat).
const ENDED_UNANSWERED = /ended its turn without/
const NOT_TAKEN = /'s turn failed|started a new Chat before|before \S+ read (it|your)|chat was deleted before|will not be answered/

/** The last thing the bot said in the chat our message landed in. */
async function lastSaid(chat: string): Promise<string | undefined> {
  if (!chat.startsWith('orca_session_id:')) return
  const r = await orca(['agent', 'read', chat, '--limit', '5', '--json'])
  const entries: { kind: string; role?: string; text?: string }[] = r.ok && Array.isArray(r.result?.entries) ? r.result.entries : []
  return entries.findLast(e => e.kind === 'message' && e.role === 'assistant' && !!e.text)?.text
}

export async function handleMail(msg: Mail): Promise<string> {
  const origin = msg.thread_id ? sent.get(msg.thread_id) : undefined
  if (!origin) { log(`mail ${msg.id} is not an answer to a voice command; ignored`); return '' }
  const who = spoken(origin.bot)
  if (ENDED_UNANSWERED.test(msg.body)) { const said = await lastSaid(origin.chat); return said ? L.t.replied(who, clip(said)) : L.t.noAnswer(who) }
  if (NOT_TAKEN.test(msg.body)) return L.t.noAnswer(who)
  return L.t.replied(who, clip(msg.body))
}

const seen = new Set<string>()
async function mailboxLoop() {
  let warned = false
  // Our own terminal's mail is ours to consume. A borrowed handle (ORCA_SENDER_HANDLE) may belong
  // to an agent, so only peek there and never take its mail.
  const args = ['orchestration', 'check', '--wait', '--timeout-ms', '25000', '--json', '--full']
  if (SENDER) args.push('--terminal', SENDER, '--peek')
  for (;;) {
    const r = await orca(args, 40_000)
    if (!r.ok || !Array.isArray(r.result?.messages)) {
      if (!warned) { warned = true; log(`mailbox check failed: ${r.error?.code} ${r.error?.message ?? ''}`) }
      await Bun.sleep(15_000)
      continue
    }
    // A wait that times out returns ok with no messages.
    for (const msg of r.result.messages as Mail[]) {
      if (seen.has(msg.id)) continue
      seen.add(msg.id)
      say(await handleMail(msg))
    }
    // --peek leaves mail unread, so --wait returns at once while any is there.
    await Bun.sleep(SENDER && r.result.messages.length ? 3000 : 200)
  }
}

async function probe() {
  await refreshBots()
  const bot = bots[0]?.name ?? '<bot>'
  for (const args of [['bot', 'list', '--json'], ['bot', 'chats', '--bot', bot, '--json'], ['bot', 'item', 'list', '--status', 'needs-you', '--bot', bot, '--json'], ['orchestration', 'check', '--peek', '--json', '--full']])
    console.log(`\n$ orca ${args.join(' ')}\n${(await orca(args)).raw.slice(0, 4000)}`)
  console.log(`\nORCA_TERMINAL_HANDLE: ${env.ORCA_TERMINAL_HANDLE ? 'set' : 'MISSING (run inside an Orca terminal)'}`)
}

if (import.meta.main) {
  const [cmd, ...rest] = process.argv.slice(2)
  if (cmd === 'probe') { await probe(); process.exit(0) }
  if (cmd === 'say') { console.log(await handleUtterance(rest.join(' '), undefined, true)); process.exit(0) }

  if (!(await refreshBots())) log('WARNING: could not list bots; will retry on each phrase.')
  setInterval(refreshBots, 60_000)
  if (HAS_SENDER) void mailboxLoop()
  else log('WARNING: no ORCA_TERMINAL_HANDLE. Run inside an Orca terminal or sends will be refused.')

  Bun.serve({
    port: PORT,
    hostname: env.ORCA_VISION_BIND ?? '0.0.0.0',
    async fetch(req, server) {
      const url = new URL(req.url)
      if (url.pathname === '/health') return Response.json({ status: 'ok', mode: 'channel', clients: clients.size, tts: false })
      if (!authed(req)) return Response.json({ error: 'unauthorized' }, { status: 401 })
      if (url.pathname === '/ws') return server.upgrade(req) ? undefined : new Response('upgrade failed', { status: 400 })
      if (url.pathname === '/message' && req.method === 'POST') {
        const body = await req.json() as { text?: string }
        const reply = await handleUtterance(body.text ?? '')
        say(reply)
        return Response.json({ ok: true, reply })
      }
      return new Response('404', { status: 404 })
    },
    websocket: {
      open: ws => { clients.add(ws); ws.send(JSON.stringify({ type: 'status', status: 'connected' })); log(`client connected (${clients.size})`) },
      close: ws => { clients.delete(ws) },
      message: async (_ws, raw) => {
        try {
          const msg = JSON.parse(String(raw)) as { text?: string; image?: string }
          let imagePath: string | undefined
          if (msg.image) { imagePath = join(INBOX_DIR, `${Date.now()}.jpg`); writeFileSync(imagePath, Buffer.from(msg.image, 'base64')) }
          log(`<- ${msg.text ?? ''}`)
          say(await handleUtterance(msg.text ?? '', imagePath))
        } catch (e) { log(`error: ${e}`); say(L.t.bridgeError) }
      },
    },
  })

  const ip = Object.values(networkInterfaces()).flat().find(n => n && n.family === 'IPv4' && !n.internal)?.address ?? 'localhost'
  log(`listening on ws://${ip}:${PORT}/ws   language: ${LANG in locales ? LANG : 'en'} (${L.speech})`)
  log(`token: ${TOKEN}`)
  log(`bots: ${bots.map(b => `${b.name} [${b.aliases.join(' | ')}]`).join(', ') || '(none)'}`)
  log(`voice confirmation: ${CONFIRM ? 'on' : 'OFF'}`)
}
