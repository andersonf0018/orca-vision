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

## iOS app (`ios/`)

Open `ios/OrcaVision.xcodeproj` in Xcode. The project file is generated from `ios/project.yml`
with [XcodeGen](https://github.com/yonaskolb/XcodeGen): after adding, renaming or removing a
file, run `xcodegen generate` inside `ios/` and commit the result.

Your Apple team ID and bundle identifier go in `ios/Local.xcconfig` (copy
`ios/Local.xcconfig.example`), which git ignores. Don't set them in Xcode's Signing tab:
that writes them into the project file. Before committing, check that
`git diff ios/OrcaVision.xcodeproj` shows no `DEVELOPMENT_TEAM` or `PRODUCT_BUNDLE_IDENTIFIER`.

The app comes from [VisionClaude](https://github.com/mrdulasolutions/visionclaude);
improvements that are not Orca-specific are best proposed there too.

## Pull requests

Keep them small, say what you tested, and follow the [Code of Conduct](CODE_OF_CONDUCT.md).
