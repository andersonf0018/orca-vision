<h1 align="center">
<pre>
 ██████╗ ██████╗  ██████╗ █████╗ 
██╔═══██╗██╔══██╗██╔════╝██╔══██╗
██║   ██║██████╔╝██║     ███████║
██║   ██║██╔══██╗██║     ██╔══██║
╚██████╔╝██║  ██║╚██████╗██║  ██║
 ╚═════╝ ╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝

██╗   ██╗██╗███████╗██╗ ██████╗ ███╗   ██╗
██║   ██║██║██╔════╝██║██╔═══██╗████╗  ██║
██║   ██║██║███████╗██║██║   ██║██╔██╗ ██║
╚██╗ ██╔╝██║╚════██║██║██║   ██║██║╚██╗██║
 ╚████╔╝ ██║███████║██║╚██████╔╝██║ ╚████║
  ╚═══╝  ╚═╝╚══════╝╚═╝ ╚═════╝ ╚═╝  ╚═══╝
</pre>
</h1>

<p align="center">
<b>Comande seus bots do Orca por voz, pelos óculos</b><br>
<sub>Fork do <a href="https://github.com/mrdulasolutions/visionclaude">VisionClaude</a>, de <a href="https://github.com/mrdulasolutions">@mrdulasolutions</a>, refeito para os bots do <a href="https://github.com/stablyai/orca">Orca</a></sub>
</p>

<p align="center">
<img src="https://img.shields.io/badge/Orca-Bots-0A84FF?style=flat-square" />
<img src="https://img.shields.io/badge/Ray--Ban_Meta-voice-0A84FF?style=flat-square&logo=meta&logoColor=white" />
<img src="https://img.shields.io/badge/iPhone-iOS_17+-0A84FF?style=flat-square&logo=apple&logoColor=white" />
<img src="https://img.shields.io/badge/No_LLM-in_the_middle-0A84FF?style=flat-square" />
<img src="https://img.shields.io/badge/License-MIT-0A84FF?style=flat-square" />
</p>

<p align="center"><a href="README.md">Read in English</a></p>

---

O **Orca Vision** permite falar com seus bots do [Orca](https://github.com/stablyai/orca) pelos óculos Meta Ray-Ban, ou só pelo iPhone. Diga o nome do bot e o pedido. Ele entrega ao bot e lê a resposta no seu ouvido. Continue falando e ele segue com o mesmo bot.

```
Óculos / iPhone  ──→  app Orca Vision  ──→  bridge no seu Mac  ──→  orca CLI  ──→  seus bots
   (sua voz)          (fala para texto)      (acha o bot)                        (fazem o trabalho)
        ◀──────────────  resposta falada  ◀──────────────────────────────────────────┘
```

- **Nada a configurar por bot.** Os bots vêm do `orca bot list`.
- **Sem LLM no meio.** O roteamento é pelo nome do bot, com tolerância a erros do reconhecimento de fala.
- **Mãos livres.** Diga "Ei Orca" e ele age; o resto do que ouve é ignorado.
- **Confirmação por voz só quando importa:** quando o nome dito pode ser de outro bot, ou a mensagem vai para todos.
- **Português e inglês** de fábrica. Outro idioma é uma entrada em `bridge/src/locales.ts`.

> **Estado: inicial.** Já foi usado a partir de um iPhone, em português, com um Orca real. A palavra de ativação e os óculos ainda não foram testados em aparelho de verdade. Veja [Limitações conhecidas](#limitações-conhecidas).

---

## O que você precisa

| Requisito | Como conseguir |
|---|---|
| Um Mac com [Orca](https://github.com/stablyai/orca) e pelo menos um bot | Rode `orca bot list` num terminal; seus bots devem aparecer |
| [Bun](https://bun.sh) | `curl -fsSL https://bun.sh/install \| bash` |
| Xcode 15 ou mais novo | Mac App Store (grátis, uns 10 GB) |
| Um iPhone com iOS 17 ou mais novo, e o cabo USB | O app é instalado do Mac pelo cabo |
| Um Apple ID | O gratuito serve; veja a nota sobre a [validade de 7 dias](#passo-6-rodar-no-iphone) |
| Óculos Meta Ray-Ban (opcional) | Tudo funciona também com o microfone do iPhone |

Não existe download na App Store. Você mesmo compila o app com o Xcode. Parece mais difícil do que é: a Parte 2 mostra cada clique, e você não escreve código.

Reserve de 30 a 45 minutos na primeira vez, a maior parte esperando o Xcode baixar.

---

## Parte 1: Iniciar o bridge no Mac

O bridge é um programa pequeno que recebe o que você falou e passa para o bot certo.

**1. Baixe o código**

```bash
git clone https://github.com/andersonf0018/orca-vision.git
```

**2. Abra um terminal dentro do Orca**

Este é o jeito mais simples: o Orca só aceita mensagens para bots vindas de um terminal dele. Abra o app do Orca, abra qualquer workspace e use um terminal ali.

Também dá para iniciar o bridge pelo Terminal.app ou iTerm. Nesse caso ele abre no Orca uma aba de terminal chamada "Orca Vision" e envia por ela; deixe essa aba aberta.

**3. Inicie**

```bash
cd caminho/para/orca-vision/bridge
ORCA_VISION_LANG=pt bun src/server.ts
```

Deve aparecer algo assim:

```
[orca-vision] listening on ws://192.168.1.20:18790/ws   language: pt (pt-BR)
[orca-vision] token: 3f9c...
[orca-vision] bots: meu-bot [meu | meu bot], outro-bot [outro | outro bot]
[orca-vision] voice confirmation: only when the bot name is unclear, or for all bots
```

Anote o **IP** (`192.168.1.20` no exemplo) e o **token**. Você vai digitar os dois no celular na Parte 3. Deixe esse terminal aberto.

**4. Teste sem o celular (opcional)**

Em outro terminal, isto mostra como uma frase seria entendida. Não envia nada:

```bash
ORCA_VISION_LANG=pt bun src/server.ts say "meu-bot, como está o build?"
```

---

## Parte 2: Instalar o app no iPhone

### Passo 1: Instalar o Xcode

Abra a **App Store** no Mac, procure **Xcode** e instale. Abra uma vez. Se ele oferecer instalar componentes extras ou a plataforma **iOS**, aceite.

### Passo 2: Abrir o projeto

```bash
open caminho/para/orca-vision/ios/OrcaVision.xcodeproj
```

Abra esse arquivo, não a pasta: se a barra lateral do Xcode mostrar uma lista de pastas embaixo de "Files", você abriu a pasta.

O Xcode começa a baixar sozinho a biblioteca dos óculos da Meta. Aparece "Resolving Package Graph" ou "Fetching" no topo da janela. Espere terminar.

### Passo 3: Entrar com seu Apple ID

Na barra de menus: **Xcode → Settings → Accounts**. Clique no **+** embaixo à esquerda, escolha **Apple Account** e entre.

### Passo 4: Dizer ao Xcode que o app é seu

1. Na barra lateral esquerda, clique no ícone azul **OrcaVision**, bem no topo.
2. No painel do meio, em **TARGETS**, clique em **OrcaVision**.
3. Clique na aba **Signing & Capabilities**.
4. Marque **Automatically manage signing**.
5. Em **Team**, escolha seu nome. Com Apple ID gratuito aparece como "Seu Nome (Personal Team)".
6. Em **Bundle Identifier**, troque `com.example.orcavision` por algo seu, por exemplo `com.seunome.orcavision`. Precisa ser único no mundo, então use seu nome.

Um aviso dizendo "no devices" some quando o iPhone é conectado (Passo 5). Qualquer outro erro vermelho embaixo do menu Team quase sempre é o bundle identifier: escolha outro.

> **Se você vai enviar mudanças para o GitHub**, não use os dois campos acima: o Xcode gravaria o ID do seu time no arquivo do projeto. Copie `ios/Local.xcconfig.example` para `ios/Local.xcconfig`, ponha ali o ID do time e o bundle identifier, e reabra o projeto. Esse arquivo é ignorado pelo git.

### Passo 5: Preparar o iPhone

1. Ligue o iPhone ao Mac pelo cabo. Desbloqueie e toque em **Confiar** quando perguntar "Confiar neste computador?".
2. No iPhone, abra **Ajustes → Privacidade e Segurança → Modo de Desenvolvedor** e ative. O celular reinicia e pede confirmação. (Essa opção só aparece depois de o celular ser ligado a um Mac com o Xcode aberto. Se não aparecer, faça o Passo 6 uma vez; o Xcode vai reclamar e a opção passa a aparecer.)

### Passo 6: Rodar no iPhone

1. No topo da janela do Xcode há um menu de dispositivo (pode estar escrito "Any iOS Device" ou o nome de um simulador). Clique e escolha **seu iPhone**.
2. Aperte o botão **▶** no canto superior esquerdo (ou **Cmd+R**).
3. A primeira compilação leva alguns minutos. Mantenha o celular desbloqueado.

Na primeira vez o celular se recusa a abrir o app e mostra **"Desenvolvedor Não Confiável"**. Resolva uma vez:

**Ajustes → Geral → VPN e Gerenciamento de Dispositivos →** toque no seu Apple ID **→ Confiar**.

Depois abra o **Orca Vision** pela tela inicial (ou aperte ▶ de novo).

Quando o app pedir, **permita** microfone, reconhecimento de fala, câmera, rede local e Bluetooth. Rede local é a que mais esquecem, e sem ela o celular não acha o Mac.

Depois de instalado o app, pode tirar o celular do cabo; ele só serve para instalar e atualizar. Se o app fechar ao desconectar, abra de novo pelo ícone. Deixe o app aberto na tela enquanto usa.

> **Validade de 7 dias.** Com Apple ID gratuito o app para de abrir depois de 7 dias. Ligue o celular e aperte ▶ de novo para renovar; seus ajustes são mantidos. Uma conta Apple Developer paga (US$ 99 por ano) estende isso para um ano.

---

## Parte 3: Conectar o app ao bridge

O celular e o Mac precisam estar no **mesmo Wi-Fi** (ou na mesma rede [Tailscale](https://tailscale.com)).

1. No app, toque na **engrenagem** para abrir Settings.
2. Em **Bridge**, preencha:

   | Campo | Valor |
   |---|---|
   | **Host** | o IP que o bridge mostrou, por exemplo `192.168.1.20` |
   | **Port** | `18790` |
   | **Token** | o token que o bridge mostrou |

3. Toque em **Test Connection**, depois **Connect**, depois **Done**.

Agora diga **"Ei Orca, listar bots"**. O app deve ler os nomes dos seus bots. Se leu, tudo até aqui funciona. Tente um pedido real: "Ei Orca", o nome de um bot e uma pergunta.

O app ouve e fala no **idioma do iPhone** (Ajustes → Geral → Idioma e Região), e o bridge acompanha. Para usar outro idioma sem mexer no telefone, escolha no app: **Settings → Voice & Speech → Language**. A interface do app continua em inglês.

---

## Parte 4: Conectar os óculos

Você pode pular esta parte e usar só o celular.

**1. Pareie os óculos.** Instale o app [Meta AI](https://apps.apple.com/app/meta-ai/id1662457680), entre na conta e siga o pareamento. Deixe atualizar os óculos se ele pedir.

**2. Verifique sua conta de desenvolvedor da Meta.** Desde 9 de dezembro de 2026 a Meta exige uma conta verificada no [Wearables Developer Center](https://wearables.developer.meta.com) e uma conta de teste designada para usar o Modo Desenvolvedor. Entre lá com a mesma conta Meta e siga a verificação.

**3. Ative o Modo Desenvolvedor no app Meta AI.** Vá em **Settings → App Info** e toque **cinco vezes** no número de **App version**. Aparece uma chave Developer Mode. Ative e toque em **Enable**.

**4. Registre o Orca Vision nos óculos.** No Orca Vision: **Settings → Meta Ray-Ban Glasses → Connect Glasses via Meta AI**. O app Meta AI abre; aprove e você volta.

**5. Troque a fonte.** **Settings → Camera Source → Meta Ray-Ban**.

Coloque os óculos e diga "Ei Orca" seguido do pedido. Sua voz entra pelos microfones dos óculos e as respostas saem pelos alto-falantes deles. O iPhone precisa ficar por perto com o app aberto: os óculos são o microfone e o alto-falante, e quem escuta é o app.

O app não mexe na câmera dos óculos, então você continua tirando suas fotos e vídeos. Para um bot ver o que você vê, ligue **Settings → Camera Source → Use Glasses Camera**; enquanto estiver ligado, o app transmite a câmera e os óculos não tiram foto. O "Hey Meta" pode não responder enquanto o app escuta, porque o app está usando o microfone dos óculos.

No Modo Desenvolvedor os óculos aceitam só um app de terceiros por vez. Registrar outro app remove este.

Ao usar o Wearables Device Access Toolkit você concorda com os [Meta Wearables Developer Terms](https://wearables.developer.meta.com/terms) e a [Acceptable Use Policy](https://wearables.developer.meta.com/acceptable-use-policy).

---

## O que dizer

**Comece com "Ei Orca".** O app escuta o tempo todo, mas só age numa frase que começa com a palavra de ativação: "Ei Orca, listar bots" ("Hey Orca" também serve). Por 20 segundos depois que ele fala, ou depois de você tocar no microfone, dá para responder sem ela ("confirma", uma continuação). "Hey Meta" não funciona: essa frase é do Meta AI. A palavra pode ser trocada ou desligada no app: **Settings → Voice & Speech → Wake Word**.

`<bot>` é qualquer nome do `orca bot list`. O `-bot` no fim do nome é opcional na fala.

| Fala | Efeito |
|---|---|
| "`<bot>`, como está o build?" | faz uma pergunta ao bot |
| "pergunta pro `<bot>` se o deploy passou" | faz uma pergunta ao bot |
| "fala com `<bot>` que pode fazer o merge" | passa uma tarefa ao bot |
| "todos os bots, parem as rondas" | envia a todos os bots não pausados |
| "confirma" / "cancela" | responde à confirmação (expira em 60 s); "cancela" também encerra a conversa com o bot atual |
| "status" / "status do `<bot>`" | o que cada bot disse por último |
| "o que precisa de mim" | itens esperando sua aprovação |
| "listar bots", "repete", "ajuda" | utilitários |

Depois de falar com um bot, uma frase sem nome de bot vai para esse mesmo bot pelos 90 segundos seguintes. Assim dá para dizer "tenta de novo" ou fazer outra pergunta sem repetir o nome.

Uma frase que termina em "?", ou começa com "pergunta" ou com uma palavra de pergunta ("qual", "como", "tem"...), vai como pergunta. Qualquer outra vai como handoff, isto é, a tarefa passa a ser do bot.

Se você disser "olha", "foto" ou "imagem", o quadro atual da câmera é salvo no Mac e o caminho vai junto na mensagem, para o bot poder abrir.

---

## Configuração

Defina antes do `bun src/server.ts`, por exemplo `ORCA_VISION_LANG=pt bun src/server.ts`.

| Variável | Padrão | Uso |
|---|---|---|
| `ORCA_VISION_LANG` | do `LANG`, senão `en` | `en` ou `pt`; vale até o app informar o idioma do iPhone |
| `ORCA_VISION_PORT` | `18790` | porta em que o celular conecta |
| `ORCA_VISION_BIND` | `0.0.0.0` | use seu IP do Tailscale para ficar fora da rede local |
| `ORCA_VISION_TOKEN` | gerado em `~/.orca-vision/token` | token que o celular apresenta |
| `ORCA_VISION_CONFIRM` | `smart` | `smart` repete o pedido e espera "confirma" só quando o nome do bot ficou em dúvida ou a mensagem vai para todos; `on` sempre; `off` nunca |
| `ORCA_VISION_FOLLOWUP` | `90` | segundos em que a conversa com um bot fica aberta para frases sem nome; `0` desliga |
| `ORCA_VISION_MAX_SPOKEN` | `450` | maior resposta lida em voz alta, em caracteres |
| `ORCA_VISION_TTS` | vazio | `say` faz o Mac ler as respostas com a voz dele e o app toca o áudio (só macOS) |
| `ORCA_VISION_TTS_VOICE` | uma voz no idioma da resposta | nome de uma voz de `say -v '?'` |
| `ORCA_SENDER_HANDLE` | vazio | handle de um terminal do Orca já existente para enviar; o bridge só espia o correio dele |
| `ORCA_VISION_WORKTREE` | `active` | workspace da aba "Orca Vision" que o bridge abre quando iniciado fora do Orca |
| `ORCA_BIN` | `orca` | caminho da CLI do Orca |

Se o reconhecimento de fala insiste em escrever o nome de um bot de outro jeito, adicione apelidos em `~/.orca-vision/aliases.json`:

```json
{ "<nome-do-bot>": ["como ele é transcrito", "outra grafia"] }
```

---

## Problemas comuns

| O que aparece | O que fazer |
|---|---|
| "O bridge precisa rodar dentro de um terminal do Orca" | O bridge não conseguiu abrir a própria aba no Orca. O Orca está aberto? Senão, inicie o bridge num terminal dentro do app do Orca |
| O app mostra desconectado, ou Test Connection falha | Mesmo Wi-Fi nos dois? O bridge ainda está rodando? O IP é o que ele mostrou? Você permitiu **Rede Local** (Ajustes do iPhone → Orca Vision)? |
| Funciona em casa e não em outro lugar | O IP muda a cada rede. Use o Tailscale e o IP fixo dele |
| "Desenvolvedor Não Confiável" | Ajustes → Geral → VPN e Gerenciamento de Dispositivos → Confiar |
| "Failed to register bundle identifier" no Xcode | Escolha outro Bundle Identifier (Parte 2, Passo 4) |
| O app parou de abrir depois de uma semana | Validade do Apple ID gratuito. Ligue o cabo e aperte ▶ de novo |
| Nunca entende o nome de um bot | Rode `bun src/server.ts say "<o que você falou>"` e adicione um apelido (veja Configuração) |
| Responde no idioma errado | O bridge segue o idioma do iPhone; só existem `en` e `pt`, e qualquer outro cai no `ORCA_VISION_LANG` |
| Ele ouve mas não faz nada | Comece com a palavra de ativação ("Ei Orca, ..."), ou desligue-a no app: Settings → Voice & Speech → Wake Word |
| Para de responder com o celular bloqueado ou no bolso | Deixe o app aberto na tela; a escuta em segundo plano não foi testada |
| Diz "Enviado" mas a resposta nunca vem, ou "status" vem vazio | Rode `bun src/server.ts probe` num terminal do Orca e abra uma issue com a saída (remova o que for privado) |
| O registro dos óculos falha | Confira o Modo Desenvolvedor e a verificação da conta (Parte 4). Se o erro falar de configuração, veja [Limitações conhecidas](#limitações-conhecidas) |

---

## Segurança

- Quem tem o token pode dar trabalho aos seus bots. Trate como senha.
- A conexão é `ws://` simples, sem criptografia própria. Prefira uma rede privada como o Tailscale a um Wi-Fi compartilhado.
- Bots novos do Orca vêm com acesso total. Considere "Ask for approval" nos bots que você comanda por voz.
- O texto falado vai para a CLI do Orca como argumento e nunca passa por um shell.

---

## Limitações conhecidas

- **Formatos de saída do Orca.** Conferidos num Orca real (1.4.302): `orca bot list`, `orca bot chats`, `orca bot item list`, `orca orchestration send` e as respostas que voltam pelo `orca orchestration check`, tanto a resposta do próprio bot quanto o aviso do Orca quando o bot termina o turno sem responder. Não visto ao vivo: uma linha de item (nenhum bot tinha item aberto; só o `title` é lido). Se algo falhar, `bun src/server.ts probe` mostra a saída real.
- **App iOS.** Usado num iPhone com o microfone do próprio telefone, em português. Ainda não testados num aparelho: a palavra de ativação, a escuta com o app em segundo plano ou o celular bloqueado, e o áudio gerado no Mac (`ORCA_VISION_TTS`).
- **Óculos.** Não testados. O toolkit da Meta está fixado na 0.5.0, a versão para a qual o código dos óculos foi escrito; a 0.6 em diante mudou essa API, então a versão fica fixada até o `RayBanManager.swift` ser migrado. Não se sabe se a 0.5.0 ainda funciona com o app Meta AI e o firmware de hoje.
- **Valores de modo desenvolvedor da Meta.** Não testado nos óculos. O `Info.plist` vem com `MetaAppID` e `ClientToken` iguais a `0`, o valor de Modo Desenvolvedor documentado para o toolkit 0.5.0, que este projeto fixa. O app de exemplo atual da Meta (toolkit 1.x) deixa os dois vazios e diz que o Modo Desenvolvedor não precisa de credenciais. Se o registro falhar com erro de configuração, tente strings vazias; se continuar falhando, crie um app no Wearables Developer Center e coloque o App ID e o Client Token na chave `MWDAT` de `ios/OrcaVision/Info.plist`.
- **Bots que não respondem por correio.** Se a configuração do bot bloqueia `orca orchestration reply`, o bridge lê a última mensagem do bot no chat, então você ouve o que o bot disse por último ali.
- **Fala solta.** Com a palavra de ativação desligada, o app age sobre tudo o que ouve, e uma frase sem nome de bot vai para o último bot com quem você falou por 90 segundos. Deixe a palavra de ativação ligada em lugares com barulho.
- **Aprovar pedidos dos bots por voz.** Ainda não dá: esta CLI do Orca não tem comando para responder ao cartão de aprovação de um bot.

---

## Créditos

O Orca Vision é um fork do **[VisionClaude](https://github.com/mrdulasolutions/visionclaude)**, de **[@mrdulasolutions](https://github.com/mrdulasolutions)** (MIT). O app de iPhone, incluindo a integração com os óculos da Meta, o reconhecimento de fala, o roteamento de áudio e a interface, é trabalho deles, com pequenas mudanças aqui.

O que este fork muda:

- **Removeu** o plugin de canal do Claude Code e o servidor gateway.
- **Adicionou** `bridge/`, que encaminha a fala para os bots do Orca pela CLI `orca`.
- **App:** renomeado para Orca Vision, com ícone próprio; saíram os "modos" de especialista, a leitura de QR code e o fallback REST; palavra de ativação "Ei Orca"; a fala segue o idioma do celular ou o escolhido em Settings; as credenciais do app Meta e o Team ID da Apple do autor original foram trocados por valores de modo desenvolvedor e por um arquivo de configuração local, ignorado pelo git.

A conexão com os óculos usa o [Wearables Device Access Toolkit](https://github.com/facebook/meta-wearables-dat-ios) da Meta.

## Licença

MIT. Veja [LICENSE](LICENSE).

## Aviso

Este projeto não é afiliado, endossado nem ligado oficialmente à Stably ou ao Orca, à Meta Platforms, Inc., à Anthropic, PBC, nem aos autores do VisionClaude. Meta, Ray-Ban e Meta Wearables Device Access Toolkit são marcas da Meta Platforms, Inc.

---

<p align="center">
Fork do <a href="https://github.com/mrdulasolutions/visionclaude">VisionClaude</a>, de <a href="https://github.com/mrdulasolutions">@mrdulasolutions</a>
</p>
