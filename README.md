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
<b>Run your Orca bots by voice, from your glasses</b><br>
<sub>A fork of <a href="https://github.com/mrdulasolutions/visionclaude">VisionClaude</a> by <a href="https://github.com/mrdulasolutions">@mrdulasolutions</a>, rebuilt for <a href="https://github.com/stablyai/orca">Orca</a> bots</sub>
</p>

<p align="center">
<img src="https://img.shields.io/badge/Orca-Bots-0A84FF?style=flat-square" />
<img src="https://img.shields.io/badge/Ray--Ban_Meta-voice-0A84FF?style=flat-square&logo=meta&logoColor=white" />
<img src="https://img.shields.io/badge/iPhone-iOS_17+-0A84FF?style=flat-square&logo=apple&logoColor=white" />
<img src="https://img.shields.io/badge/No_LLM-in_the_middle-0A84FF?style=flat-square" />
<img src="https://img.shields.io/badge/License-MIT-0A84FF?style=flat-square" />
</p>

<p align="center"><a href="README.pt-BR.md">Leia em português</a></p>

---

**Orca Vision** lets you talk to your [Orca](https://github.com/stablyai/orca) bots through Meta Ray-Ban glasses, or just your iPhone. Say a bot's name and what you want. It hands the request to the bot and reads the bot's answer into your ear. Keep talking and it stays with the same bot.

```
Glasses / iPhone  ──→  Orca Vision app  ──→  bridge on your Mac  ──→  orca CLI  ──→  your bots
   (your voice)         (speech to text)       (finds the bot)                      (do the work)
        ◀──────────────  spoken reply  ◀───────────────────────────────────────────────┘
```

- **Nothing to configure per bot.** Bots are discovered from `orca bot list`.
- **No LLM in the middle.** Routing is by bot name, with tolerance for speech-recognition slips.
- **Hands-free.** Say "Hey Orca" and it acts; anything else it hears is ignored.
- **Confirmation by voice only when it matters:** when the name you said could be another bot's, or the message goes to every bot.
- **English and Portuguese** out of the box. Another language is one entry in `bridge/src/locales.ts`.

> **Status: early.** It has been used from an iPhone, in Portuguese, against a real Orca. The wake word and the glasses have not been tried on real hardware yet. See [Known gaps](#known-gaps).

## Contents

- [What you need](#what-you-need)
- [Part 1: Start the bridge on your Mac](#part-1-start-the-bridge-on-your-mac)
- [Part 2: Install the app on your iPhone](#part-2-install-the-app-on-your-iphone)
- [Part 3: Connect the app to the bridge](#part-3-connect-the-app-to-the-bridge)
- [Part 4: Connect the glasses](#part-4-connect-the-glasses)
- [What to say](#what-to-say)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [Security](#security)
- [Known gaps](#known-gaps)
- [Credits](#credits)

---

## What you need

| Requirement | How to get it |
|---|---|
| A Mac with [Orca](https://github.com/stablyai/orca) and at least one bot | Run `orca bot list` in a terminal; you should see your bots |
| [Bun](https://bun.sh) | `curl -fsSL https://bun.sh/install \| bash` |
| Xcode 15 or newer | Mac App Store (free, about 10 GB) |
| An iPhone on iOS 17 or newer, and its USB cable | The app is installed from your Mac over the cable |
| An Apple ID | A free one works; see the note on [7-day expiry](#step-6-run-it-on-your-iphone) |
| Meta Ray-Ban glasses (optional) | Everything works with the iPhone's own microphone too |

There is no App Store download. You build the app yourself with Xcode. It sounds harder than it is: Part 2 walks through every click, and you never have to write code.

Plan for about 30 to 45 minutes the first time, most of it waiting for Xcode to download.

---

## Part 1: Start the bridge on your Mac

The bridge is a small program that receives what you said and passes it to the right bot.

**1. Get the code**

```bash
git clone https://github.com/andersonf0018/orca-vision.git
```

**2. Open a terminal inside Orca**

This is the simplest setup: Orca only accepts messages to bots from one of its own terminals. Open the Orca app, open any workspace, and use a terminal there.

You can also start the bridge from Terminal.app or iTerm. It then opens a terminal tab named "Orca Vision" in Orca and sends from it; leave that tab open.

**3. Start it**

```bash
cd path/to/orca-vision/bridge
bun src/server.ts
```

You should see something like:

```
[orca-vision] listening on ws://192.168.1.20:18790/ws   language: en (en-US)
[orca-vision] token: 3f9c...
[orca-vision] bots: my-bot [my | my bot], other-bot [other | other bot]
[orca-vision] voice confirmation: only when the bot name is unclear, or for all bots
```

Write down the **IP** (`192.168.1.20` here) and the **token**. You will type both into the phone in Part 3. Leave this terminal open.

The bridge answers in the language your iPhone uses, which the app tells it. Until the phone connects it uses `ORCA_VISION_LANG` (for example `ORCA_VISION_LANG=pt bun src/server.ts`).

**4. Try it without a phone (optional)**

In another terminal, this shows how a sentence would be understood. It sends nothing:

```bash
bun src/server.ts say "my-bot, how is the build?"
```

---

## Part 2: Install the app on your iPhone

### Step 1: Install Xcode

Open the **App Store** on your Mac, search for **Xcode**, and install it. Open it once. If it offers to install extra components or the **iOS** platform, accept.

### Step 2: Open the project

```bash
open path/to/orca-vision/ios/OrcaVision.xcodeproj
```

Open that file, not the folder: if Xcode's sidebar shows a plain list of folders under "Files", you opened the folder.

Xcode starts downloading the Meta glasses library by itself. You will see "Resolving Package Graph" or "Fetching" at the top of the window. Wait until it finishes.

### Step 3: Sign in with your Apple ID

In the menu bar: **Xcode → Settings → Accounts**. Click **+** at the bottom left, choose **Apple Account**, and sign in.

### Step 4: Tell Xcode the app is yours

1. In the left sidebar, click the blue **OrcaVision** icon at the very top.
2. In the middle panel, under **TARGETS**, click **OrcaVision**.
3. Click the **Signing & Capabilities** tab.
4. Tick **Automatically manage signing**.
5. In **Team**, pick your name. With a free Apple ID it shows as "Your Name (Personal Team)".
6. In **Bundle Identifier**, replace `com.example.orcavision` with something of your own, for example `com.yourname.orcavision`. It must be unique in the world, so use your name.

A warning that says "no devices" goes away once your iPhone is plugged in (Step 5). Any other red error under the Team menu is almost always the bundle identifier: pick another one.

> **If you will push changes to GitHub**, don't use the two fields above: Xcode would write your team ID into the project file. Copy `ios/Local.xcconfig.example` to `ios/Local.xcconfig`, put your team ID and bundle identifier there, and reopen the project. That file is ignored by git.

### Step 5: Prepare the iPhone

1. Plug the iPhone into the Mac with the cable. Unlock it and tap **Trust** when it asks "Trust This Computer?".
2. On the iPhone, open **Settings → Privacy & Security → Developer Mode** and turn it on. The phone restarts and asks you to confirm. (This switch only shows up after the phone has been plugged into a Mac with Xcode open. If you don't see it, do Step 6 once; Xcode will complain, and then the switch appears.)

### Step 6: Run it on your iPhone

1. At the top of the Xcode window there is a device menu (it may say "Any iOS Device" or a simulator name). Click it and choose **your iPhone**.
2. Press the **▶** button at the top left (or **Cmd+R**).
3. The first build takes a few minutes. Keep the phone unlocked.

The first time, the phone refuses to open the app and says **"Untrusted Developer"**. Fix it once:

**Settings → General → VPN & Device Management →** tap your Apple ID **→ Trust**.

Then open **Orca Vision** from the home screen (or press ▶ again).

When the app asks, **allow** the microphone, speech recognition, camera, local network and Bluetooth. Local network is the one people miss, and without it the phone cannot find your Mac.

Once the app is installed you can unplug the phone; the cable is only for installing and updating. If the app closes when you unplug it, open it again from the home screen. Keep it open on screen while you use it.

> **7-day expiry.** With a free Apple ID the app stops opening after 7 days. Plug the phone in and press ▶ again to renew it; your settings are kept. A paid Apple Developer account ($99 a year) extends this to one year.

---

## Part 3: Connect the app to the bridge

The phone and the Mac must be on the **same Wi-Fi** (or the same [Tailscale](https://tailscale.com) network).

1. In the app, tap the **gear** icon to open Settings.
2. Under **Bridge**, fill in:

   | Field | Value |
   |---|---|
   | **Host** | the IP the bridge printed, for example `192.168.1.20` |
   | **Port** | `18790` |
   | **Token** | the token the bridge printed |

3. Tap **Test Connection**, then **Connect**, then **Done**.

Now say **"Hey Orca, list bots"** ("Ei Orca, listar bots" in Portuguese). The app should read your bots' names back. If it does, everything up to here works. Try a real request next: "Hey Orca", a bot's name and a question.

The app listens and speaks in your **iPhone's language** (Settings → General → Language & Region), and the bridge follows it. To use another language without changing the phone, pick it in the app: **Settings → Voice & Speech → Language**.

---

## Part 4: Connect the glasses

You can skip this part and use the phone alone.

**1. Pair the glasses.** Install the [Meta AI app](https://apps.apple.com/app/meta-ai/id1662457680), sign in, and follow its pairing steps. Let it update the glasses if it asks.

**2. Verify your Meta developer account.** Since December 9, 2026, Meta requires a verified account on the [Wearables Developer Center](https://wearables.developer.meta.com) and a designated test account before Developer Mode can be used. Sign in there with the same Meta account and follow the verification steps.

**3. Turn on Developer Mode in the Meta AI app.** Go to **Settings → App Info** and tap the **App version** number **five times**. A Developer Mode switch appears. Turn it on and tap **Enable**.

**4. Register Orca Vision with the glasses.** In Orca Vision: **Settings → Meta Ray-Ban Glasses → Connect Glasses via Meta AI**. The Meta AI app opens; approve, and you are sent back.

**5. Switch the source.** **Settings → Camera Source → Meta Ray-Ban**.

Put the glasses on and say "Hey Orca" followed by your request. Your voice goes through the glasses' microphones and the answers come through their speakers. The iPhone has to stay nearby with the app open: the glasses are the microphone and speaker, and the app does the listening.

The app leaves the glasses' camera alone, so you can keep taking your own photos and videos. To let a bot see what you see, turn on **Settings → Camera Source → Use Glasses Camera**; while it is on, the app streams the camera and the glasses cannot take photos. "Hey Meta" may not answer while the app is listening, because the app is using the glasses' microphone.

In Developer Mode the glasses accept only one third-party app at a time. Registering another app unregisters this one.

By using the Wearables Device Access Toolkit you agree to the [Meta Wearables Developer Terms](https://wearables.developer.meta.com/terms) and [Acceptable Use Policy](https://wearables.developer.meta.com/acceptable-use-policy).

---

## What to say

**Start with "Hey Orca".** The app listens all the time, but acts only on a sentence that starts with the wake word: "Hey Orca, list bots". For 20 seconds after it speaks, or after you tap the microphone, you can answer without it ("confirm", a follow-up). "Hey Meta" will not work: that phrase belongs to Meta AI. The wake word can be changed or turned off in the app: **Settings → Voice & Speech → Wake Word**.

`<bot>` is any name from `orca bot list`. A trailing `-bot` in the name is optional when speaking.

| English | Português | Effect |
|---|---|---|
| "`<bot>`, how is the build?" | "`<bot>`, como está o build?" | asks the bot a question |
| "ask `<bot>` if the deploy passed" | "pergunta pro `<bot>` se o deploy passou" | asks the bot a question |
| "tell `<bot>` to merge PR 12" | "fala com `<bot>` que pode fazer o merge" | hands the bot a task |
| "all bots, stop the rounds" | "todos os bots, parem as rondas" | sends to every bot that isn't paused |
| "confirm" / "cancel" | "confirma" / "cancela" | answers a read-back (expires after 60 s); "cancel" also ends the conversation with the current bot |
| "status" / "status of `<bot>`" | "status" / "status do `<bot>`" | what each bot last said |
| "what needs me" | "o que precisa de mim" | items waiting for your approval |
| "list bots", "repeat", "help" | "listar bots", "repete", "ajuda" | utilities |

After you talk to a bot, a sentence with no bot name goes to that same bot for the next 90 seconds, so you can say "try again" or ask a follow-up without repeating the name.

A sentence that ends in "?", or starts with "ask" or a question word ("what", "how", "is"...), goes as a question. Anything else goes as a handoff, meaning the bot owns the task.

If you say "look", "photo" or "image", the current camera frame is saved on the Mac and its path is added to the message, so the bot can open it.

---

## Configuration

Set these before `bun src/server.ts`, for example `ORCA_VISION_LANG=pt bun src/server.ts`.

| Variable | Default | Purpose |
|---|---|---|
| `ORCA_VISION_LANG` | from `LANG`, else `en` | `en` or `pt`; used until the app reports the phone's language |
| `ORCA_VISION_PORT` | `18790` | port the phone connects to |
| `ORCA_VISION_BIND` | `0.0.0.0` | set to your Tailscale IP to stay off the local network |
| `ORCA_VISION_TOKEN` | generated in `~/.orca-vision/token` | token the phone must present |
| `ORCA_VISION_CONFIRM` | `smart` | `smart` reads the request back and waits for "confirm" only when the bot name is unclear or the message goes to all bots; `on` always does; `off` never does |
| `ORCA_VISION_FOLLOWUP` | `90` | seconds a conversation with a bot stays open for sentences without a name; `0` turns it off |
| `ORCA_VISION_MAX_SPOKEN` | `450` | longest reply read aloud, in characters |
| `ORCA_VISION_TTS` | unset | `say` makes the Mac read replies with its own voice and the app plays the audio (macOS only) |
| `ORCA_VISION_TTS_VOICE` | a voice in the reply's language | a voice name from `say -v '?'` |
| `ORCA_SENDER_HANDLE` | unset | an existing Orca terminal handle to send from; the bridge only peeks at its mail |
| `ORCA_VISION_WORKTREE` | `active` | workspace for the "Orca Vision" tab the bridge opens when started outside Orca |
| `ORCA_BIN` | `orca` | path to the Orca CLI |

If speech recognition keeps writing a bot's name differently, add spoken aliases in `~/.orca-vision/aliases.json`:

```json
{ "<bot-name>": ["how it gets transcribed", "another spelling"] }
```

---

## Troubleshooting

| What you see | What to do |
|---|---|
| "The bridge must run inside an Orca terminal" | The bridge could not open its own tab in Orca. Is Orca running? Otherwise start the bridge from a terminal inside the Orca app |
| The app says disconnected, or Test Connection fails | Same Wi-Fi on both? Is the bridge still running? Is the IP the one it printed? Did you allow **Local Network** (iPhone Settings → Orca Vision)? |
| It works at home but not elsewhere | The IP changes per network. Use Tailscale and its fixed IP |
| "Untrusted Developer" | Settings → General → VPN & Device Management → Trust |
| "Failed to register bundle identifier" in Xcode | Pick a different Bundle Identifier (Part 2, Step 4) |
| The app stopped opening after a week | Free Apple ID expiry. Plug in and press ▶ again |
| It never understands a bot's name | Run `bun src/server.ts say "<what you said>"`, then add an alias (see Configuration) |
| It answers in the wrong language | The bridge follows the iPhone's language; only `en` and `pt` exist, anything else falls back to `ORCA_VISION_LANG` |
| It hears you but does nothing | Start with the wake word ("Hey Orca, ..."), or turn it off in the app: Settings → Voice & Speech → Wake Word |
| It stops answering with the phone locked or in your pocket | Keep the app open on screen; listening in the background has not been tested |
| "Sent", but you never hear a reply, or "status" is empty | Run `bun src/server.ts probe` inside an Orca terminal and open an issue with the output (remove anything private) |
| Glasses registration fails | Check Developer Mode and account verification (Part 4). If the error mentions configuration, see [Known gaps](#known-gaps) |

---

## Security

- Whoever holds the token can give work to your bots. Treat it like a password.
- The connection is plain `ws://`, not encrypted on its own. Prefer a private network such as Tailscale over shared Wi-Fi.
- New Orca bots default to full access. Consider "Ask for approval" for bots you drive by voice.
- Spoken text is passed to the Orca CLI as an argument and is never run through a shell.

---

## Known gaps

- **Orca output formats.** Checked against a real Orca (1.4.302): `orca bot list`, `orca bot chats`, `orca bot item list`, `orca orchestration send`, and replies coming back through `orca orchestration check`, both a bot's own reply and Orca's notice when a bot ends its turn without one. Not seen live: an item row (no bot had an open item; only `title` is read). If something misbehaves, `bun src/server.ts probe` shows the real output.
- **iOS app.** Used on an iPhone with the phone's own microphone, in Portuguese. Not tried on a device yet: the wake word, listening with the app in the background or the phone locked, and audio played from the Mac (`ORCA_VISION_TTS`).
- **Glasses.** Not tested. Meta's toolkit is pinned to 0.5.0, the version the glasses code was written for; 0.6 and later changed that API, so the pin stays until `RayBanManager.swift` is migrated. Whether 0.5.0 still works with today's Meta AI app and glasses firmware is unknown.
- **Meta developer-mode values.** Not tested on glasses. `Info.plist` ships with `MetaAppID` and `ClientToken` set to `0`, the Developer Mode value documented for toolkit 0.5.0, which this project pins. Meta's current sample app (toolkit 1.x) leaves both empty and says Developer Mode needs no credentials. If registration fails with a configuration error, try empty strings; if it still fails, create an app in the Wearables Developer Center and put its App ID and Client Token under the `MWDAT` key in `ios/OrcaVision/Info.plist`.
- **Bots that can't reply by mail.** If a bot's setup blocks `orca orchestration reply`, the bridge reads the bot's last chat message instead, so you hear whatever the bot said last in that chat.
- **Stray speech.** With the wake word off, the app acts on everything it hears, and a sentence with no bot name goes to the bot you last talked to for 90 seconds. Leave the wake word on in noisy places.
- **Approving bot requests by voice.** Not possible yet: this Orca CLI has no command to answer a bot's approval card.

---

## Project layout

```
bridge/                     # runs on your Mac
├── src/server.ts           # WebSocket server, Orca CLI calls, voice session
├── src/parse.ts            # sentence -> intent (pure, tested)
├── src/locales.ts          # English and Portuguese
└── test/                   # bun test, with a simulated Orca CLI
ios/                        # the iPhone app (Swift/SwiftUI), from VisionClaude
├── OrcaVision/             # sources
├── project.yml             # the Xcode project is generated from this (xcodegen)
└── Local.xcconfig.example  # where your Apple team and bundle id go, outside git
```

Run the tests with `cd bridge && bun test`.

---

## Credits

Orca Vision is a fork of **[VisionClaude](https://github.com/mrdulasolutions/visionclaude)** by **[@mrdulasolutions](https://github.com/mrdulasolutions)** (MIT). The iPhone app, including the Meta glasses integration, speech recognition, audio routing and interface, is their work, with small changes here.

What this fork changes:

- **Removed** the Claude Code channel plugin and the standalone gateway server.
- **Added** `bridge/`, which routes speech to Orca bots through the `orca` CLI.
- **App:** renamed to Orca Vision, with its own icon; the expert "modes", QR scanning and the REST fallback are gone; a "Hey Orca" wake word; speech follows the phone's language or the one picked in Settings; the original author's Meta app credentials and Apple team ID are replaced by developer-mode values and a local, git-ignored config file.

The glasses connection uses Meta's [Wearables Device Access Toolkit](https://github.com/facebook/meta-wearables-dat-ios).

## License

MIT. See [LICENSE](LICENSE).

## Disclaimer

This project is not affiliated with, endorsed by, or officially connected to Stably or Orca, Meta Platforms, Inc., Anthropic, PBC, or the VisionClaude authors. Meta, Ray-Ban and the Meta Wearables Device Access Toolkit are trademarks of Meta Platforms, Inc.

---

<p align="center">
Forked from <a href="https://github.com/mrdulasolutions/visionclaude">VisionClaude</a> by <a href="https://github.com/mrdulasolutions">@mrdulasolutions</a>
</p>
