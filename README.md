# Sound Garden

A calm, illustrated phonics reference for UK children aged 4 to 6. Each plant is one vowel sound. Each branch is one way to spell it. Each flower is an example word.

See `BRIEF.md` for the full product brief.

## Commands

```bash
npm install
npm run validate   # check every plant file against the data rules (blocks deploy)
npm test           # unit tests
npm run test:e2e   # end-to-end tests in Chromium (builds first)
npm run dev        # local dev server
npm run build      # validate + typecheck + build
```

Needs Node 22.18 or newer (the validator runs on Node's built-in TypeScript support).

## Adding a plant

1. Write `src/data/plants/<id>.json` following `ai.json`. Set `"status": "ready"`.
2. Add its words to `src/data/allowed-words.txt`.
3. Run `npm run validate`.

Plants appear in the garden in file-name order.

## Data notes

- Phonemes use the notation teachers write on the board (`/ai/`, `/k/`, `/th/`), not IPA.
- An unstressed vowel is written `schwa`.
- A split digraph is one segment with non-adjacent indexes: `cake` → `{ "idx": [1, 3], "phoneme": "/ai/", "target": true }`.

## Open questions for the phonics check

These need a phonics lead or Year 1 teacher before the /ai/ plant goes near a school.

1. **obey.** The first vowel is unstressed in southern British English, so its segment is marked `schwa`. It is also abstract and less decodable at Phase 5. Suggested swap: drop it, or replace it with _hey_.
2. **May.** Kept with its capital, as the month. Some teachers prefer to avoid proper nouns in a spelling reference.
3. **prey.** Correct, but a less familiar word for a 5-year-old.
4. **they.** The `th` is voiced. It is written `/th/`, as most schemes do.

## Offline

The built site registers a service worker (`src/sw.template.js`, filled in by the build step in `vite.config.ts`). On the first visit it saves every file, both recorded voices included. After that the site works with no connection. Each build has a new version, so devices pick up changes on their next visit online.

## Recorded audio

Word clips are in `public/audio/<voice>/`. See `public/audio/README.md` for how they are made (ElevenLabs, dev-time only) and the listening check every clip needs.

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: validate the data, typecheck, unit tests, end-to-end tests, build, then publish to GitHub Pages. If any step fails, nothing is published.

## Changes from the brief

Owner decisions, made after the MVP:

- **2026-12-10: points in "Which branch?".** A right pick plays a soft ding (`public/audio/ding.wav`, made by `scripts/make-ding.ts`) and opens one of ten buds; ten end the round. A wrong pick makes no sound and takes no points away; it shows where the word grows, as before. Nothing is saved between visits. This replaces the brief's "no points" and "same result for right or wrong" rules for this activity only. "Odd one out" still has no score.
- **2026-12-10: spoken questions.** Both activities read their question aloud in the recorded voice, lighting up each word. Questions never name a sound on its own (the brief's whole-words rule still holds).
- **2026-12-10: "For teachers" guide.** A quiet button in the garden's bottom-right corner opens a short guide for the adult: how plants, branches and flowers work, which sounds and spellings are grown (read from the data), the two activities, ways to use it in class, and the offline and voice options. It is on the garden page only, so children inside a plant never see it. Code in `src/teachers.ts`.
