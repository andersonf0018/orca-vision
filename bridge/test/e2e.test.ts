import { expect, test, beforeAll, afterAll } from 'bun:test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const dir = mkdtempSync(join(tmpdir(), 'orca-vision-'))
const PORT = 18000 + Math.floor(Math.random() * 500)
let proc: ReturnType<typeof Bun.spawn>

beforeAll(async () => {
  proc = Bun.spawn(['bun', join(import.meta.dir, '../src/server.ts')], {
    env: { ...process.env, ORCA_BIN: join(import.meta.dir, 'mock-orca.sh'), MOCK_DIR: dir, ORCA_VISION_HOME: dir, ORCA_VISION_PORT: String(PORT), ORCA_VISION_TOKEN: 'test-token-0123456789', ORCA_VISION_LANG: 'en', ORCA_TERMINAL_HANDLE: 't1' },
    stderr: 'ignore',
  })
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/health`); return } catch { await Bun.sleep(100) } }
})
afterAll(() => proc.kill())

test('rejects a wrong token', async () => {
  expect((await fetch(`http://localhost:${PORT}/ws?token=nope`)).status).toBe(401)
})

test('speak, confirm, send, hear the reply', async () => {
  const got: string[] = []
  const ws = new WebSocket(`ws://localhost:${PORT}/ws?token=test-token-0123456789`)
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
