/** Spoken-language packs. Add a language by adding an entry here. */
export type Locale = {
  speech: string                       // BCP-47 tag the phone should use for speech
  filler: string[]                     // words skipped before the bot name
  ask: string[]                        // verbs that make the message a question
  interrogative: string[]              // how a question starts, for speech without a "?"
  all: string[]                        // "everyone"
  allSkip: string[]                    // words allowed between "all" and "bots"
  afterName: string[]                  // words dropped right after the bot name
  letters: Record<string, string> | null // how letters are spoken (for acronyms)
  re: Record<'confirm' | 'cancel' | 'help' | 'repeat' | 'needs' | 'list' | 'status' | 'image', RegExp>
  t: {
    and: string; or: string; allBots: string; aBot: string; cut: string; paused: string
    help: (example: string) => string
    nothingSaid: string; cancelled: string; nothingPending: string; noOrca: string; needSender: string; bridgeError: string
    bots: (list: string) => string
    whatToSay: (who: string) => string
    whichBot: (list: string) => string
    isPaused: (who: string) => string
    confirm: (question: boolean, who: string, body: string) => string
    sent: (who: string) => string
    failed: (who: string) => string
    replied: (who: string, body: string) => string
    noAnswer: (who: string) => string
    cantRead: (who: string, code: string) => string
    noChats: (who: string) => string
    chats: (who: string, n: number, title: string) => string
    needsFail: (code: string) => string
    needsHas: (who: string, n: number, titles: string) => string
    nothingNeeds: string
    image: (path: string) => string
    subject: string
  }
}

const en: Locale = {
  speech: 'en-US',
  filler: ['tell', 'ask', 'have', 'message', 'send', 'to', 'the', 'a', 'hey', 'hi', 'ok', 'please', 'bot', 'bots', 'client', 'orca'],
  ask: ['ask'],
  interrogative: ['what', 'whats', 'which', 'how', 'when', 'where', 'who', 'why', 'is', 'are', 'was', 'were', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'has', 'have', 'any'],
  all: ['all', 'everyone', 'everybody'],
  allSkip: ['the', 'of', 'my'],
  afterName: ['bot', 'bots', 'that'],
  letters: null,
  re: {
    confirm: /^(confirm|confirmed|yes|yep|yeah|send it|go ahead|do it)\b/,
    cancel: /^(cancel|no|nope|never mind|nevermind|forget it|stop)\b/,
    help: /^(help|commands)\b/,
    repeat: /^(repeat|say that again|again)\b/,
    needs: /(needs me|need me|needs you|waiting on me|pending|approvals)/,
    list: /^(list|which|what)\b.*\bbots?\b/,
    status: /^(status|summary|report)\b/,
    image: /\b(look|see this|photo|picture|image|in front of me)\b/,
  },
  t: {
    and: 'and', or: 'or', allBots: 'all bots', aBot: 'A bot', cut: '… reply cut short.', paused: 'paused',
    help: ex => `Say a bot's name and what you want, for example: ${ex}, how is the build? Also: status, what needs me, list bots, repeat.`,
    nothingSaid: "I haven't said anything yet.", cancelled: 'Cancelled.', nothingPending: 'Nothing to confirm.',
    noOrca: "I couldn't reach Orca. Is it running?",
    needSender: 'The bridge must run inside an Orca terminal to send.',
    bridgeError: 'The bridge hit an error. Check its log.',
    bots: l => `Bots: ${l}.`,
    whatToSay: w => `What should I tell ${w}?`,
    whichBot: l => `Which bot? ${l}.`,
    isPaused: w => `${w} is paused.`,
    confirm: (q, w, b) => `${q ? 'Ask' : 'Hand to'} ${w}: ${b}. Confirm?`,
    sent: w => `Sent to ${w}.`,
    failed: w => `Failed for ${w}.`,
    replied: (w, b) => `${w} replied: ${b}`,
    noAnswer: w => `${w} didn't answer.`,
    cantRead: (w, c) => `${w}: couldn't read, ${c}.`,
    noChats: w => `${w}: no chats.`,
    chats: (w, n, title) => `${w}: ${n} chat${n > 1 ? 's' : ''}, latest: ${title}.`,
    needsFail: c => `Couldn't list what needs you: ${c}.`,
    needsHas: (w, n, titles) => `${w} has ${n}: ${titles}`,
    nothingNeeds: 'Nothing is waiting on you.',
    image: p => `Image from the glasses: ${p}`,
    subject: 'Voice command',
  },
}

const pt: Locale = {
  speech: 'pt-BR',
  filler: ['fala', 'falar', 'fale', 'diz', 'dizer', 'diga', 'pede', 'pedir', 'peca', 'pergunta', 'perguntar', 'pergunte', 'manda', 'mandar', 'mande', 'avisa', 'avisar', 'avise', 'com', 'pro', 'pra', 'para', 'ao', 'a', 'o', 'os', 'as', 'bot', 'bots', 'bote', 'botes', 'cliente', 'do', 'da', 'ei', 'oi', 'orca'],
  ask: ['pergunta', 'perguntar', 'pergunte'],
  interrogative: ['qual', 'quais', 'como', 'quando', 'onde', 'quem', 'quanto', 'quantos', 'quantas', 'por que', 'porque', 'o que', 'que', 'cade', 'tem', 'teve', 'ja', 'esta', 'estao', 'foi', 'sera'],
  all: ['todos', 'todas', 'geral'],
  allSkip: ['os', 'as', 'meus'],
  afterName: ['bot', 'bots', 'bote', 'botes', 'que'],
  letters: { a: 'a', b: 'be', c: 'ce', d: 'de', e: 'e', f: 'efe', g: 'ge', h: 'aga', i: 'i', j: 'jota', k: 'ca', l: 'ele', m: 'eme', n: 'ene', o: 'o', p: 'pe', q: 'que', r: 'erre', s: 'esse', t: 'te', u: 'u', v: 've', w: 'dablio', x: 'xis', y: 'ipsilon', z: 'ze' },
  re: {
    confirm: /^(confirma|confirmo|confirmar|confirmado|sim|pode mandar|pode enviar|manda|envia|isso)\b/,
    cancel: /^(cancela|cancelar|nao|esquece|deixa)\b/,
    help: /^(ajuda|comandos)\b/,
    repeat: /^(repete|repita|repetir)\b/,
    needs: /(precisa de mim|pendencias|pendentes|aprovacoes)/,
    list: /^(lista|listar|listas|quais)\b.*\b(bots?|botes?|robos?)\b/, // speech writes "bots" as "botes"
    status: /^(status|resumo|situacao)\b/,
    image: /\b(olha|veja|ve isso|foto|imagem|estou vendo|na minha frente)\b/,
  },
  t: {
    and: 'e', or: 'ou', allBots: 'todos os bots', aBot: 'Um bot', cut: '… resposta cortada.', paused: 'pausado',
    help: ex => `Diga o nome do bot e o pedido, por exemplo: ${ex}, como está o build? Também: status, o que precisa de mim, listar bots, repete.`,
    nothingSaid: 'Ainda não falei nada.', cancelled: 'Cancelado.', nothingPending: 'Nada para confirmar.',
    noOrca: 'Não consegui falar com o Orca. Ele está aberto?',
    needSender: 'O bridge precisa rodar dentro de um terminal do Orca para enviar.',
    bridgeError: 'Deu erro no bridge. Veja o log.',
    bots: l => `Bots: ${l}.`,
    whatToSay: w => `O que eu digo para ${w}?`,
    whichBot: l => `Para qual bot? ${l}.`,
    isPaused: w => `${w} está pausado.`,
    confirm: (q, w, b) => `${q ? 'Perguntar a' : 'Passar para'} ${w}: ${b}. Confirma?`,
    sent: w => `Enviado para ${w}.`,
    failed: w => `Falhou para ${w}.`,
    replied: (w, b) => `${w} respondeu: ${b}`,
    noAnswer: w => `${w} não respondeu.`,
    cantRead: (w, c) => `${w}: não consegui ler, ${c}.`,
    noChats: w => `${w}: sem conversas.`,
    chats: (w, n, title) => `${w}: ${n} conversa${n > 1 ? 's' : ''}, última: ${title}.`,
    needsFail: c => `Não consegui listar pendências: ${c}.`,
    needsHas: (w, n, titles) => `${w} tem ${n}: ${titles}`,
    nothingNeeds: 'Nada esperando você.',
    image: p => `Imagem dos óculos: ${p}`,
    subject: 'Comando por voz',
  },
}

export const locales: Record<string, Locale> = { en, pt }
