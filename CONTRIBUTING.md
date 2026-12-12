# Contributing to Orca Vision

Thanks for helping out.

## Bridge (`bridge/`)

```bash
cd bridge
bun install   # types only
bun test      # parser tests plus an end-to-end run against a simulated Orca CLI
```

- Speech parsing lives in `src/parse.ts` and is pure; add a test in `test/parse.test.ts` for any new phrase.
- A new language is one entry in `src/locales.ts`.
- Never put real bot, client or company names in code, tests or docs. Tests use made-up names.
- If an Orca command's output differs from what the bridge expects, attach `bun src/server.ts probe` output (with private details removed) to your issue.

## iOS app (`ClaudeVision/ios/`)

Open `ClaudeVision/ios/ClaudeVision.xcodeproj` in Xcode. The app comes from
[VisionClaude](https://github.com/mrdulasolutions/visionclaude); improvements that are not
Orca-specific are best proposed there too.

## Pull requests

Keep them small, say what you tested, and follow the [Code of Conduct](CODE_OF_CONDUCT.md).
