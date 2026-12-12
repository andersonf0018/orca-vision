#!/usr/bin/env bun
/**
 * orca-vision: talk to your Orca bots through Meta Ray-Ban glasses.
 *
 * The Orca Vision iOS app connects here over a WebSocket. Bots are discovered
 * from `orca bot list`; nothing about your bots is hard-coded.
 *
 * `orca orchestration send` needs a sender terminal. Inside an Orca terminal
 * that is ORCA_TERMINAL_HANDLE. Outside Orca the bridge opens a terminal tab
 * named "Orca Vision" and sends from it (or set ORCA_SENDER_HANDLE yourself).
 *
 *   bun src/server.ts                 start the bridge
 *   bun src/server.ts probe           print raw Orca CLI output (diagnostics)
 *   bun src/server.ts say "<phrase>"  show how a phrase is understood; sends nothing
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'fs'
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
const AUDIO_DIR = join(STATE_DIR, 'audio')
let SENDER = env.ORCA_SENDER_HANDLE ?? ''
const BORROWED = !!SENDER // a handle the user pointed us at may be an agent's: never take its mail
let hasSender = !!(SENDER || env.ORCA_TERMINAL_HANDLE)
const TTS = env.ORCA_VISION_TTS === 'say' && process.platform === 'darwin'
// smart (default): read back and wait for "confirm" only when the bot's name could be another
// bot's, or the message goes to every bot. on: always. off: never.
const CONFIRM: 'smart' | 'always' | 'off' = env.ORCA_VISION_CONFIRM === 'off' ? 'off' : env.ORCA_VISION_CONFIRM === 'on' ? 'always' : 'smart'
// After talking to a bot, a sentence with no bot name goes to the same bot for this long.
const FOLLOWUP_MS = Number(env.ORCA_VISION_FOLLOWUP ?? 90) * 1000
const CONFIRM_TTL_MS = 60_000
const MAX_SPOKEN = Number(env.ORCA_VISION_MAX_SPOKEN ?? 450)
const langKey = (tag: string) => { const k = tag.slice(0, 2).toLowerCase(); return k in locales ? k : undefined }
let LANG = langKey(env.ORCA_VISION_LANG ?? env.LANG ?? 'en') ?? 'en'
let L = locales[LANG]
mkdirSync(INBOX_DIR, { recursive: true })
mkdirSync(AUDIO_DIR, { recursive: true })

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

/** The app says which language the phone speaks ("pt-BR"); it wins over ORCA_VISION_LANG. */
function setLang(tag: unknown) {
  const k = typeof tag === 'string' ? langKey(tag) : undefined
  if (!k || k === LANG) return
  LANG = k; L = locales[k]
  const extra = loadUserAliases()
  for (const b of bots) b.aliases = aliasesFor(b.name, L, extra[b.name])
  log(`language: ${LANG} (from the app)`)
}

/** Outside an Orca terminal: send from a terminal tab of our own, reused across restarts. */
async function ensureSender(): Promise<void> {
  if (hasSender) return
  const file = join(STATE_DIR, 'sender')
  let handle = ''
  try { handle = readFileSync(file, 'utf8').trim() } catch {}
  if (handle && !(await orca(['terminal', 'show', '--terminal', handle, '--json'])).ok) handle = ''
  if (!handle) {
    // `cat` swallows the "you have mail" line Orca types into the terminal.
    const r = await orca(['terminal', 'create', '--worktree', env.ORCA_VISION_WORKTREE ?? 'active', '--title', 'Orca Vision', '--command', 'cat > /dev/null', '--json'])
    handle = r.ok && typeof r.result?.terminal?.handle === 'string' ? r.result.terminal.handle : ''
    if (!handle) { log(`could not open a sender terminal: ${r.error?.code} ${r.error?.message ?? ''}`); return }
    writeFileSync(file, handle)
    log(`opened the Orca terminal tab "Orca Vision" to send from (${handle}); leave it open`)
  }
  SENDER = handle; hasSender = true
}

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
let talkingTo: { id: string; at: number } | null = null // the bot of the current conversation
let lastReply = ''

async function dispatch(p: Pending): Promise<string> {
  const ok: Bot[] = [], bad: string[] = []
  for (const bot of p.targets) {
    const r = await sendToBot(bot, p.body, p.type)
    if (r.ok) { ok.push(bot); if (p.targets.length === 1) talkingTo = { id: bot.id, at: Date.now() } } else { bad.push(`${spoken(bot)} (${r.error?.code ?? 'error'})`); log(`send to ${bot.name} failed: ${r.raw.slice(0, 300)}`) }
  }
  return [ok.length ? L.t.sent(names(ok)) : '', bad.length ? L.t.failed(join2(bad, L.t.and)) : ''].filter(Boolean).join(' ')
}

export async function handleUtterance(spoken_: string, saveImage?: () => string, dryRun = false): Promise<string> {
  // Builds of the app from before this fork's fix wrap the sentence in a "mode" prompt.
  const text = spoken_.replace(/^\[Mode: [^\]]*\][\s\S]*?\n\nUser: /, '')
  const now = Date.now()
  if (pending && now - pending.at > CONFIRM_TTL_MS) pending = null
  if (awaitingTarget && now - awaitingTarget.at > CONFIRM_TTL_MS) awaitingTarget = null
  if (!bots.length && !(await refreshBots())) return L.t.noOrca

  let intent = parse(text, !!pending, bots, L)
  if (awaitingTarget && intent.kind === 'target_only') intent = { kind: 'send', targets: intent.targets, body: awaitingTarget.body, type: awaitingTarget.type, sure: intent.sure }
  // A follow-up: no name, but we were just talking to a bot.
  const current = talkingTo && now - talkingTo.at < FOLLOWUP_MS ? bots.find(b => b.id === talkingTo!.id && !b.paused) : undefined
  if (intent.kind === 'need_target' && current) intent = { kind: 'send', targets: [current], body: intent.body, type: intent.type, sure: true }
  const options = () => join2([...bots.map(spoken), L.all[0]], L.t.or)

  switch (intent.kind) {
    case 'empty': return ''
    case 'help': return L.t.help(bots[0] ? spoken(bots[0]) : 'bot')
    case 'repeat': return lastReply || L.t.nothingSaid
    case 'list': await refreshBots(); return L.t.bots(bots.map(b => spoken(b) + (b.paused ? ` ${L.t.paused}` : '')).join(', '))
    case 'status': return (await Promise.all(intent.targets.map(statusOf))).join(' ')
    case 'needs': return needsYou()
    case 'cancel': pending = null; awaitingTarget = null; talkingTo = null; return L.t.cancelled
    case 'stray_confirm': return L.t.nothingPending
    case 'confirm': { const p = pending!; pending = null; return dryRun ? `[dry-run] -> ${names(p.targets)}` : dispatch(p) }
    case 'target_only': return L.t.whatToSay(names(intent.targets))
    case 'need_target': awaitingTarget = { body: intent.body, type: intent.type, at: now }; return L.t.whichBot(options())
    case 'send': {
      awaitingTarget = null
      if (intent.targets.length === 1 && intent.targets[0].paused) return L.t.isPaused(spoken(intent.targets[0]))
      // The camera frame is written to disk only when the request talks about a picture.
      const body = saveImage && L.re.image.test(norm(intent.body)) ? `${intent.body}\n\n${L.t.image(saveImage())}` : intent.body
      const p: Pending = { targets: intent.targets, body, type: intent.type, at: now }
      if (!hasSender && !dryRun) return L.t.needSender
      const ask = CONFIRM === 'always' || (CONFIRM === 'smart' && (!intent.sure || intent.targets.length > 1))
      if (!ask) return dryRun ? `[dry-run] -> ${names(p.targets)} (${p.type}): ${p.body}` : dispatch(p)
      pending = p
      return L.t.confirm(p.type === 'question', names(p.targets), intent.body.replace(/[.?!\s]+$/, ''))
    }
  }
  return ''
}

// ── Server (the app's protocol) ──────────────────────────────────────────────
const clients = new Set<ServerWebSocket<unknown>>()
let seq = 0
// Optional: the Mac reads the reply and the app plays the file (ORCA_VISION_TTS=say).
const voices = new Map<string, string>()
async function voiceFor(locale: string): Promise<string> {
  if (env.ORCA_VISION_TTS_VOICE) return env.ORCA_VISION_TTS_VOICE
  if (!voices.has(locale)) {
    const list = await new Response(Bun.spawn(['say', '-v', '?'], { stdout: 'pipe' }).stdout).text()
    const line = list.split('\n').find(l => new RegExp(`\\s${locale.replace('-', '_')}\\s+#`).test(l))
    voices.set(locale, line ? line.split(/\s+[a-z]{2}_[A-Z]{2}\s+#/)[0].trim() : '')
  }
  return voices.get(locale)!
}
async function synth(text: string): Promise<string | undefined> {
  try {
    for (const f of readdirSync(AUDIO_DIR)) if (Date.now() - statSync(join(AUDIO_DIR, f)).mtimeMs > 600_000) unlinkSync(join(AUDIO_DIR, f))
    const name = `${crypto.randomUUID()}.m4a`, voice = await voiceFor(L.speech)
    const proc = Bun.spawn(['say', ...(voice ? ['-v', voice] : []), '-o', join(AUDIO_DIR, name), '--data-format=aac', text.replace(/^-+/, '')], { stderr: 'ignore' })
    return (await proc.exited) === 0 ? `/audio/${name}` : undefined
  } catch (e) { log(`tts failed: ${e}`); return }
}

async function say(text: string) {
  if (!text) return
  lastReply = text
  const audio_url = TTS ? await synth(text) : undefined
  const data = JSON.stringify({ type: 'reply', id: `ov${Date.now()}-${++seq}`, text, ...(audio_url ? { audio_url } : {}) })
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
  talkingTo = { id: origin.bot.id, at: Date.now() } // its answer keeps the conversation open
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
  if (SENDER) args.push('--terminal', SENDER)
  if (BORROWED) args.push('--peek')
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
      void say(await handleMail(msg))
    }
    // --peek leaves mail unread, so --wait returns at once while any is there.
    await Bun.sleep(BORROWED && r.result.messages.length ? 3000 : 200)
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
  await ensureSender()
  if (hasSender) void mailboxLoop()
  else log('WARNING: no sender terminal. Run inside an Orca terminal or sends will be refused.')

  Bun.serve({
    port: PORT,
    hostname: env.ORCA_VISION_BIND ?? '0.0.0.0',
    async fetch(req, server) {
      const url = new URL(req.url)
      if (url.pathname === '/health') return Response.json({ status: 'ok', mode: 'channel', clients: clients.size, tts: TTS })
      // The app fetches audio without the token; names are random and files live ten minutes.
      const audio = /^\/audio\/([0-9a-f-]{36}\.m4a)$/.exec(url.pathname)
      if (audio) { const f = Bun.file(join(AUDIO_DIR, audio[1])); return (await f.exists()) ? new Response(f, { headers: { 'content-type': 'audio/mp4' } }) : new Response('404', { status: 404 }) }
      if (!authed(req)) return Response.json({ error: 'unauthorized' }, { status: 401 })
      if (url.pathname === '/ws') return server.upgrade(req) ? undefined : new Response('upgrade failed', { status: 400 })
      if (url.pathname === '/message' && req.method === 'POST') {
        const body = await req.json() as { text?: string; lang?: string }
        setLang(body.lang)
        const reply = await handleUtterance(body.text ?? '')
        void say(reply)
        return Response.json({ ok: true, reply })
      }
      return new Response('404', { status: 404 })
    },
    websocket: {
      open: ws => { clients.add(ws); ws.send(JSON.stringify({ type: 'status', status: 'connected' })); log(`client connected (${clients.size})`) },
      close: ws => { clients.delete(ws) },
      message: async (_ws, raw) => {
        try {
          const msg = JSON.parse(String(raw)) as { text?: string; image?: string; lang?: string }
          setLang(msg.lang)
          const image = msg.image
          const saveImage = image ? () => { const f = join(INBOX_DIR, `${Date.now()}.jpg`); writeFileSync(f, Buffer.from(image, 'base64'), { mode: 0o600 }); return f } : undefined
          log(`<- ${msg.text ?? ''}`)
          void say(await handleUtterance(msg.text ?? '', saveImage))
        } catch (e) { log(`error: ${e}`); void say(L.t.bridgeError) }
      },
    },
  })

  const ip = Object.values(networkInterfaces()).flat().find(n => n && n.family === 'IPv4' && !n.internal)?.address ?? 'localhost'
  log(`listening on ws://${ip}:${PORT}/ws   language: ${LANG} (${L.speech})${TTS ? '   voice: this Mac' : ''}`)
  log(`token: ${TOKEN}`)
  log(`bots: ${bots.map(b => `${b.name} [${b.aliases.join(' | ')}]`).join(', ') || '(none)'}`)
  log(`voice confirmation: ${CONFIRM === 'smart' ? 'only when the bot name is unclear, or for all bots' : CONFIRM === 'always' ? 'always' : 'OFF'}`)
}
