import { expect, test, describe } from 'bun:test'
import { locales } from '../src/locales'
import { aliasesFor, parse, type Bot } from '../src/parse'

const mk = (L: any): Bot[] => [['id-chief', 'chief'], ['id-acme', 'acme-bot'], ['id-xyz', 'xyz-bot']].map(([id, name]) => ({ id, name, aliases: aliasesFor(name, L) }))

describe('en', () => {
  const L = locales.en, bots = mk(L), p = (s: string, pend = false) => parse(s, pend, bots, L) as any
  test('name then request', () => { const i = p('acme, how is the build?'); expect(i.kind).toBe('send'); expect(i.targets[0].name).toBe('acme-bot'); expect(i.type).toBe('question'); expect(i.body).toBe('how is the build?') })
  test('ask verb', () => { const i = p('ask xyz if the deploy passed'); expect(i.targets[0].name).toBe('xyz-bot'); expect(i.type).toBe('question'); expect(i.body).toBe('if the deploy passed') })
  test('handoff', () => { const i = p('tell the acme bot to merge PR 12'); expect(i.type).toBe('handoff'); expect(i.body).toBe('to merge PR 12') })
  test('spelled acronym', () => expect(p('x y z run the tests').targets[0].name).toBe('xyz-bot'))
  test('misheard name', () => expect(p('acmy run the tests').targets[0].name).toBe('acme-bot'))
  test('everyone', () => { const i = p('all bots stop the rounds'); expect(i.targets.length).toBe(3); expect(i.body).toBe('stop the rounds') })
  test('no target', () => expect(p('run the tests').kind).toBe('need_target'))
  test('name only', () => expect(p('chief').kind).toBe('target_only'))
  test('status', () => { expect(p('status').targets.length).toBe(3); expect(p('status of xyz').targets[0].name).toBe('xyz-bot') })
  test('confirm only when pending', () => { expect(p('yes', true).kind).toBe('confirm'); expect(p('yes').kind).toBe('stray_confirm'); expect(p('yes please merge it').kind).toBe('need_target') })
  test('utilities', () => { expect(p('what needs me').kind).toBe('needs'); expect(p('list bots').kind).toBe('list'); expect(p('repeat').kind).toBe('repeat') })
})

describe('pt', () => {
  const L = locales.pt, bots = mk(L), p = (s: string, pend = false) => parse(s, pend, bots, L) as any
  test('nome e pedido', () => { const i = p('acme, como está o build?'); expect(i.targets[0].name).toBe('acme-bot'); expect(i.type).toBe('question') })
  test('pergunta pro', () => { const i = p('pergunta pro xyz se o deploy passou'); expect(i.targets[0].name).toBe('xyz-bot'); expect(i.body).toBe('se o deploy passou') })
  test('sigla falada', () => expect(p('xis ipsilon zê roda os testes').targets[0].name).toBe('xyz-bot'))
  test('todos', () => expect(p('todos os bots parem as rondas').body).toBe('parem as rondas'))
  test('confirma', () => { expect(p('confirma', true).kind).toBe('confirm'); expect(p('cancela', true).kind).toBe('cancel') })
  test('status do bot', () => expect(p('status do xyz').targets[0].name).toBe('xyz-bot'))
  test('como a fala escreve', () => {
    expect(p('Listar botes').kind).toBe('list')
    const i = p('Bote da Acmi'); expect(i.kind).toBe('target_only'); expect(i.targets[0].name).toBe('acme-bot')
    const t = p('Todos'); expect(t.kind).toBe('target_only'); expect(t.targets.length).toBe(3)
  })
})

describe('how sure the name is', () => {
  const L = locales.en
  const twins: Bot[] = [['a', 'anna'], ['b', 'hanna'], ['c', 'zebra']].map(([id, name]) => ({ id, name, aliases: aliasesFor(name, L) }))
  test('a name close to two bots is not sure', () => expect((parse('anna run the tests', false, twins, L) as any).sure).toBe(false))
  test('a name far from every other bot is sure, even when misheard', () => expect((parse('zebre run the tests', false, twins, L) as any).sure).toBe(true))
  test('everyone is never sure', () => expect((parse('all bots stop', false, twins, L) as any).sure).toBe(false))
})
