# Credits and AI disclosure

Cutoff was built for [AWS Winter Hacks](https://www.wemakedevs.org/aws/winter). This repository contains a local demonstration. It doesn't require a cloud account. The optional Verified Permissions preview uses the operator's own AWS account.

## What the team built

The team defined the winter delay scenario and the conditions that make a booking actionable. The project implements evidence review, time-zone and cutoff calculations, task ownership and revalidation, Cedar authorization, PostgreSQL transactions and the responsive interface. It uses a fictional example and synthetic tests.

- The team developed the landing concept with **Dot**. The supplied design included the Delhi fog, runway, aircraft and font files. We rebuilt the page as React components, connected it to the same calculations as the example and applied its design throughout the app. A motion reference informed the pacing. No frames from that video ship in the product.
- **OpenAI Codex** assisted with implementation, design integration, debugging, testing, documentation, demo scripting and editing. **OpenAI image generation** produced the original travel objects. An [early Delhi illustration](docs/art/delhi-study.webp) records a design iteration. The app uses the team’s [fog scene](docs/screens/home.webp).
- **Claude** (Anthropic) reviewed the code and the submission against the event rules. It wrote the fix for arrival updates phrased as “X instead of Y”, train arrival support, the WhatsApp and email buttons, the Cedar Analysis proofs, the Amazon Verified Permissions adapter and setup script, their tests, the GitHub Actions workflow, LICENSE, SECURITY.md, .editorconfig, .nvmrc and the documentation updates.
- **[Meta Model API](https://dev.meta.ai/docs/choose-a-model)** is an optional runtime service. The tested models were Muse Voice Transcribe 1.0, Ember 1.1, Spark 1.3 and Wonder 1.0. They assist with transcription and proposals. The server performs validation, authorization and writes. No model weights or provider credentials are included.
- **[eSpeak NG](https://github.com/espeak-ng/espeak-ng)** generated synthetic voice fixtures. The review video uses local speech synthesis with **[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)**, the [ONNX distribution](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) and Kokoro.js. The narration voice is `af_heart`. The Kokoro model card lists Apache-2.0. Playwright captured the app, and [FFmpeg](https://ffmpeg.org/) encoded the original captures, captions and audio. The video contains edited cuts, stills of the running app and clearly identified local test results. No participant study or live provider contact took place.

## Runtime components

| Component                                                                                                                                         | Purpose                                        | License                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| [Cedar](https://github.com/cedar-policy/cedar) via `@cedar-policy/cedar-wasm`                                                                     | AWS open-source policy engine, running locally | Apache-2.0                                         |
| [AWS SDK for JavaScript](https://github.com/aws/aws-sdk-js-v3) `@aws-sdk/client-verifiedpermissions`                                              | Optional Verified Permissions preview          | Apache-2.0                                         |
| [PostgreSQL](https://www.postgresql.org/about/licence/)                                                                                           | Persistence and concurrency control            | PostgreSQL License                                 |
| [embedded-postgres](https://www.npmjs.com/package/embedded-postgres), [pg](https://node-postgres.com/)                                            | Local cluster and driver                       | MIT wrapper and driver, separate database license  |
| [React and React DOM](https://react.dev/), [React Router](https://reactrouter.com/), [TanStack Query](https://tanstack.com/query)                 | Client, routes and refresh                     | MIT                                                |
| [Temporal polyfill](https://github.com/js-temporal/temporal-polyfill)                                                                             | Zone and instant arithmetic                    | ISC                                                |
| [Zod](https://zod.dev/), [Express](https://expressjs.com/), [Helmet](https://helmetjs.github.io/), [cookie](https://www.npmjs.com/package/cookie) | Input contracts and HTTP service               | MIT                                                |
| [node-argon2](https://github.com/ranisalt/node-argon2), [tsx](https://tsx.is/)                                                                    | Password hashing and server execution          | MIT                                                |
| [Lucide](https://lucide.dev/license)                                                                                                              | Functional icons                               | ISC with MIT notices for inherited icons           |
| [Plus Jakarta Sans](https://github.com/google/fonts/blob/main/ofl/plusjakartasans/OFL.txt)                                                        | Locally served variable font                   | [SIL OFL 1.1](apps/web/public/story/OFL.txt)       |
| [Material Symbols Outlined](https://developers.google.com/fonts/docs/material_symbols)                                                            | Locally served glyph subset                    | [Apache-2.0](apps/web/public/story/Apache-2.0.txt) |

The [browser license file](apps/web/public/browser-licenses.txt) reproduces notices supplied by the installed web packages. The build also ships [font notices](apps/web/public/story/NOTICES.txt). Run `node --import tsx scripts/browser-notices.ts --check` after installation to verify the dependency notices.

## Development and testing

[Cedar Analysis](https://github.com/cedar-policy/cedar) (`cedar-policy` and `cedar-policy-symcc`, Apache-2.0) proves properties of the access rules in [tools/cedar-proofs](tools/cedar-proofs). It talks to the [cvc5](https://github.com/cvc5/cvc5) SMT solver (BSD-3-Clause), which CI downloads from the official release and which is not distributed with Cutoff. Rust crate versions and checksums are in [tools/cedar-proofs/Cargo.lock](tools/cedar-proofs/Cargo.lock).

Node.js and npm run the project. TypeScript and Playwright use Apache-2.0. Vite, its React plugin, DefinitelyTyped packages, ESLint, its JavaScript and React Hooks packages, typescript-eslint and Prettier use MIT. The axe-core Playwright integration uses MPL-2.0. Exact versions, package sources, integrity hashes and recorded license identifiers are in [package-lock.json](package-lock.json). Dependencies retain their own licenses. The original team work is shared for event review.
