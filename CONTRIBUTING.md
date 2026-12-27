# Contributing to APEX KART

Feedback is welcome in English, 简体中文, 繁體中文, 日本語, 한국어, Español and Português. A short report in your own language is useful. You don't need to write code.

[Report a bug or suggest an idea](https://github.com/IceDuD/apex-kart/issues) · [Play](https://icedud.github.io/apex-kart/) · [AI driver spec](./docs/APEX-KART-Driver-v0.2.en.md) · [车手规范](./docs/APEX-KART-Driver-v0.2.md)

## Report a bug

Tell us which screen, circuit, mode, language, browser or app version, and device you used. For layout issues, mention portrait or landscape. Include the shortest steps to reproduce the problem, what you expected and what happened. For multiplayer, note whether you hosted or joined, the two languages and whether you used the website or LAN. Remove personal details, room codes, private URLs and unrelated notifications from screenshots.

## Suggest a translation

Quote the current label and suggest a replacement. A screenshot with the relevant button highlighted or a note about the local racing term helps. Short labels for the steering controls can differ from longer prose. Tell us if a name or number appears in the wrong place.

The locale list and matching rules live in [locale.js](./assets/locale.js). The dictionaries in [assets/i18n](./assets/i18n/) are grouped by screen. Each row contains the exact English key followed by `zh-Hant`, `ja`, `ko`, `es` and `pt-BR`. The original `zh-Hans` text and English fallback live in the markup or the two source arguments to `kartT`. Preserve named placeholders, deliberate spaces, and empty strings. Never translate user or model names, IDs, file formats or saved data.

For documentation, keep the navigation order and functionality equivalent across all seven project pages. English lives in [README.md](./README.md). Keep the seven driver kit guides and the offline trainer in sync. For driver format changes, also update both the English and Chinese specifications. The maintainer can check consistency with `node --test test/readme-consistency.test.js test/i18n-coverage.test.js test/driver-kit.test.js` and run the full suite with `npm test` on Node.js 22.6 or later.

## Suggest a feature

What player problem would it solve? Describe one race situation where it would help, and how someone could tell whether it worked. A quick sketch or a comparison between two approaches is welcome.

## Share your AI driver

You can share your own driver with friends now. Use the [driver kit](./assets/APEX-KART-Driver-Kit.zip), validate the file and exchange only your own `nickname-model.kartai.json`. Include its revision, supported tracks, training approach and any limitations. Keep training credentials, private datasets and executable scripts out of the submission. On one computer, open [AI drivers](https://icedud.github.io/apex-kart/?board=drivers&track=0), import both files and compare them from each side of the grid.

Ideas for a future community collection are welcome in Issues. There is no public submission service or automatic publication of drivers.

## Permissions

This is a personal project under the [playtest license](./LICENSE.md). For modifications or redistribution outside the terms of that license, first obtain written permission from the relevant rights holders. Share only material you have permission to share. This guide does not change the license.
