import { expect, test, beforeAll, afterAll } from 'bun:test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const dir = mkdtempSync(join(tmpdir(), 'orca-vision-'))
const PORT = 18000 + Math.floor(Math.random() * 500)
let proc: ReturnType<typeof Bun.spawn>

beforeAll(async () => {
  proc = Bun.spawn(['bun', join(import.meta.dir, '../src/server.ts')], {
    env: { ...process.env, ORCA_BIN: join(import.meta.dir, 'mock-orca.sh'), MOCK_DIR: dir, ORCA_VISION_HOME: dir, ORCA_VISION_PORT: String(PORT), ORCA_VISION_TOKEN: 'test-token-0123456789', ORCA_VISION_LANG: 'en', ORCA_VISION_CONFIRM: 'on', ORCA_TERMINAL_HANDLE: 't1' },
    stderr: 'ignore',
  })
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/health`); return } catch { await Bun.sleep(100) } }
})
afterAll(() => proc.kill())

test('rejects a wrong token', async () => {
  expect((await fetch(`http://127.0.0.1:${PORT}/ws?token=nope`)).status).toBe(401)
})

test('speak, confirm, send, hear the reply', async () => {
  const got: string[] = []
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=test-token-0123456789`)
  ws.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.type === 'reply') got.push(m.text) }
  await new Promise(r => (ws.onopen = r))
  const hostile = 'acme; rm -rf / $(whoami) how is the build?'
  ws.send(JSON.stringify({ text: hostile, source: 'rayban' }))
  await Bun.sleep(400)
  expect(got[0]).toContain('Confirm?')
  ws.send(JSON.stringify({ text: 'yes' }))
  await Bun.sleep(1500)
  ws.close()
  expect(got[1]).toBe('Sent to acme.')
  expect(got[2]).toBe('acme replied: done')
  const sent = readFileSync(join(dir, 'sent.log'), 'utf8')
  expect(sent).toContain('--to bot:id-acme --type question')
  expect(sent).toContain('rm -rf / $(whoami) how is the build?') // delivered as text, never executed
})

test('a bot that ends its turn without replying is read from its chat', async () => {
  const got: string[] = []
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=test-token-0123456789`)
  ws.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.type === 'reply') got.push(m.text) }
  await new Promise(r => (ws.onopen = r))
  ws.send(JSON.stringify({ text: 'ask xyz if the deploy passed' }))
  await Bun.sleep(400)
  ws.send(JSON.stringify({ text: 'confirm' }))
  await Bun.sleep(1800)
  ws.close()
  expect(got).toEqual(['Ask xyz: if the deploy passed. Confirm?', 'Sent to xyz.', 'xyz replied: Said only in my chat.'])
})

test('status reads the most recent chat; needs-you reads item titles', async () => {
  const post = async (text: string) => (await (await fetch(`http://127.0.0.1:${PORT}/message`, { method: 'POST', headers: { authorization: 'Bearer test-token-0123456789' }, body: JSON.stringify({ text }) })).json() as { reply: string }).reply
  expect(await post('status of acme')).toBe('acme: Build is green.')
  expect(await post('what needs me')).toBe('chief has 1: Approve the release.')
})

test('the app picks the language', async () => {
  const post = async (body: object) => (await (await fetch(`http://127.0.0.1:${PORT}/message`, { method: 'POST', headers: { authorization: 'Bearer test-token-0123456789' }, body: JSON.stringify(body) })).json() as { reply: string }).reply
  expect(await post({ text: 'listar bots', lang: 'pt-BR' })).toBe('Bots: chief, acme, xyz, legacy pausado.')
  expect(await post({ text: 'list bots', lang: 'en-US' })).toBe('Bots: chief, acme, xyz, legacy paused.')
})

test('outside Orca it opens its own sender terminal', async () => {
  const dir2 = mkdtempSync(join(tmpdir(), 'orca-vision-'))
  const env: Record<string, string | undefined> = { ...process.env, ORCA_BIN: join(import.meta.dir, 'mock-orca.sh'), MOCK_DIR: dir2, ORCA_VISION_HOME: dir2, ORCA_VISION_PORT: String(PORT + 1), ORCA_VISION_TOKEN: 'test-token-0123456789', ORCA_VISION_LANG: 'en', ORCA_VISION_CONFIRM: 'off' }
  delete env.ORCA_TERMINAL_HANDLE; delete env.ORCA_SENDER_HANDLE
  const p2 = Bun.spawn(['bun', join(import.meta.dir, '../src/server.ts')], { env, stderr: 'ignore' })
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT + 1}/health`); break } catch { await Bun.sleep(100) } }
    const r = await (await fetch(`http://127.0.0.1:${PORT + 1}/message`, { method: 'POST', headers: { authorization: 'Bearer test-token-0123456789' }, body: JSON.stringify({ text: 'tell acme to run the tests' }) })).json() as { reply: string }
    expect(r.reply).toBe('Sent to acme.')
    expect(readFileSync(join(dir2, 'sent.log'), 'utf8')).toContain('--from term_mock')
    expect(readFileSync(join(dir2, 'sender'), 'utf8')).toBe('term_mock')
  } finally { p2.kill() }
})

test('an older app build that wraps the sentence in a mode prompt still works', async () => {
  const r = await (await fetch(`http://127.0.0.1:${PORT}/message`, { method: 'POST', headers: { authorization: 'Bearer test-token-0123456789' }, body: JSON.stringify({ text: '[Mode: General] You are a versatile vision assistant. Describe what you see.\n\nUser: list bots', lang: 'en-US' }) })).json() as { reply: string }
  expect(r.reply).toBe('Bots: chief, acme, xyz, legacy paused.')
})

test('a camera frame is saved only when the request mentions a picture', async () => {
  const { readdirSync } = await import('fs')
  const frames = () => { try { return readdirSync(join(dir, 'inbox')).length } catch { return 0 } }
  const got: string[] = []
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=test-token-0123456789`)
  ws.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.type === 'reply') got.push(m.text) }
  await new Promise(r => (ws.onopen = r))
  const image = Buffer.from('not really a jpeg').toString('base64')
  ws.send(JSON.stringify({ text: 'list bots', image, lang: 'en-US' })); await Bun.sleep(300)
  expect(frames()).toBe(0)
  ws.send(JSON.stringify({ text: 'acme, look at this photo', image, lang: 'en-US' })); await Bun.sleep(300)
  expect(frames()).toBe(1)
  ws.send(JSON.stringify({ text: 'cancel' })); await Bun.sleep(200)
  ws.close()
  expect(got.at(-1)).toBe('Cancelled.')
})

test('by default it sends at once, follows up with the same bot, and confirms only when unsure', async () => {
  const dir3 = mkdtempSync(join(tmpdir(), 'orca-vision-'))
  const port = PORT + 2
  const p3 = Bun.spawn(['bun', join(import.meta.dir, '../src/server.ts')], { env: { ...process.env, ORCA_BIN: join(import.meta.dir, 'mock-orca.sh'), MOCK_DIR: dir3, ORCA_VISION_HOME: dir3, ORCA_VISION_PORT: String(port), ORCA_VISION_TOKEN: 'test-token-0123456789', ORCA_VISION_LANG: 'en', ORCA_VISION_CONFIRM: '', ORCA_TERMINAL_HANDLE: 't1' }, stderr: 'ignore' })
  const post = async (text: string) => (await (await fetch(`http://127.0.0.1:${port}/message`, { method: 'POST', headers: { authorization: 'Bearer test-token-0123456789' }, body: JSON.stringify({ text }) })).json() as { reply: string }).reply
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${port}/health`); break } catch { await Bun.sleep(100) } }
    expect(await post('acme how is the build')).toBe('Sent to acme.')          // clear name: no read-back
    expect(await post('try again')).toBe('Sent to acme.')                      // no name: same bot
    expect(await post('all bots stop the rounds')).toContain('Confirm?')       // everyone: always asks
    expect(await post('cancel')).toBe('Cancelled.')
    expect(await post('try again')).toContain('Which bot?')                    // cancel ended the conversation
    expect(await post('yes')).toBe('Nothing to confirm.')
    const sent = readFileSync(join(dir3, 'sent.log'), 'utf8').trim().split('\n')
    expect(sent.length).toBe(2)
    expect(sent[0]).toContain('--to bot:id-acme --type question')              // a question without a "?"
    expect(sent[1]).toContain('--to bot:id-acme --type handoff')
  } finally { p3.kill() }
})
