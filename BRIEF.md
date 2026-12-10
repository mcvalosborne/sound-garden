# Sound Garden: MVP brief for a coding agent

## Kickoff prompt

Paste this into Claude Code from an empty repo folder:

```
Read BRIEF.md in full before writing code. Build the MVP it describes, milestone by
milestone. After each milestone, run the checks listed for it and stop to show me the
result. Do not add anything listed under "Out of scope". Ask before adding any
dependency not named in the brief.
```

## What it is

A calm, illustrated phonics reference for UK children aged 4 to 6. Each plant is one vowel sound (phoneme). Each branch is one way to spell that sound (grapheme). Each flower on a branch is an example word. A child taps around, hears words, and sees which letters make the sound.

It teaches one idea: **the same sound can be spelled in different ways.** This is Phase 5 in Letters and Sounds, usually Year 1, and it is where many confident early readers stall.

## Who it is for

- **Child:** reads simple words, knows single-letter sounds and most digraphs, starting alternative spellings. Uses it with an adult or alone for 5 minutes.
- **Teacher or phonics lead:** will judge it in about ten seconds on whether the phonics is correct. If the data is wrong, nothing else matters.

## MVP scope

One plant, done properly: **/ai/**. The data model and code must make plants 2 to 6 a data-only change.

| In the MVP | Not in the MVP |
|---|---|
| The /ai/ plant, 5 branches, 5 to 8 words each | Plants 2 to 6 (data stubs only) |
| Garden view showing 6 plant slots, 5 marked "growing soon" | Galaxy / solar system view |
| Tap a branch to open it, tap a flower for word detail | Accounts, progress tracking, scores |
| Word detail: letters split into sound beads, target spelling highlighted, play button | Spoken isolated phonemes |
| Optional "Which branch?" sort activity | Any live AI call in the child-facing app |
| Works fully offline once loaded | Teacher dashboard |
| Data validation script and test suite | Recorded audio (slot is built, files are not) |

## Phonics rules (non-negotiable)

- Use the notation teachers write on the board: /ai/, /ee/, /igh/, /oa/, /oo/. Not IPA.
- Never pronounce an isolated phoneme with speech synthesis. It says "buh" for /b/ and undermines trust with teachers. Speak whole words only.
- A split digraph (a_e in "cake") is one grapheme. Show it as one bead linked across the consonant, not as two separate letters.
- No invented mnemonics, characters or rhymes that could clash with a school's scheme (Little Wandle, Read Write Inc, Essential Letters and Sounds).
- Pronunciation is southern British English. Where a word is regional (e.g. "bath" in /ar/ later), leave it out.

## Data model

One JSON file per plant in `src/data/plants/`. Every word lists its segments by letter index, so the app never guesses how to split a word.

```json
{
  "id": "ai",
  "phoneme": "/ai/",
  "label": "ai as in rain",
  "status": "ready",
  "branches": [
    {
      "grapheme": "a_e",
      "words": [
        {
          "word": "cake",
          "segments": [
            { "idx": [0], "phoneme": "/k/" },
            { "idx": [1, 3], "phoneme": "/ai/", "target": true },
            { "idx": [2], "phoneme": "/k/" }
          ]
        }
      ]
    }
  ]
}
```

Rules the validator enforces:
1. Every letter index of the word appears in exactly one segment.
2. Each word has exactly one `target` segment, and its letters (in index order, with `_` for a split) equal the branch grapheme.
3. No word appears in two branches or two plants.
4. Every word is 3 to 8 letters and on the allowed word list in `src/data/allowed-words.txt` (common, concrete, child-safe words).
5. Plants with `"status": "growing"` may have no branches; the UI shows them as seedlings.

### Seed data for /ai/

Check every segmentation against the validator before relying on it.

| Branch | Words |
|---|---|
| ai | rain, train, paint, snail, wait, tail, chain, sail |
| ay | play, day, stay, tray, spray, say, May |
| a_e | cake, make, snake, plate, game, gate, name, wave |
| eigh | eight, weigh, sleigh, weight |
| ey | they, grey, prey, obey |

Stubs with `"status": "growing"`: /ee/, /igh/, /oa/, /oo/ (long, as in moon), /oo/ (short, as in book).

## Screens and interactions

1. **Garden:** six plants on a parchment ground. /ai/ is full grown; the rest are seedlings with their sound label under the soil. Tap /ai/ to zoom in.
2. **Plant:** the branches separate, each labelled with its spelling (ai, ay, a-e, eigh, ey). Tap a branch and its flowers open.
3. **Word card:** the word in large type, its letters grouped into sound beads, the target bead glowing, and a play button that speaks the whole word. Close returns to the plant.
4. **Which branch? (optional leaf in the corner):** shows one word with its spellings hidden. The child taps the branch it belongs on. A wrong tap gently shows where it really grows. No score, no sound effect, no failure state.

All of it must work by touch, mouse and keyboard (Tab, Enter, Escape, arrow keys between flowers).

## Design rules

**Do:**
- Victorian botanical plate feel: muted greens and earth tones, hand-drawn line quality, off-white paper ground
- Serif display face for words (Fraunces or EB Garamond), self-hosted
- Slow, physical motion only: a flower opening, a leaf moving on hover. Respect `prefers-reduced-motion`
- Large touch targets (at least 48 px), text at least 28 px on word cards

**Do not:**
- Points, stars, streaks, badges, levels, confetti, timers, buzzers
- Mascots, talking letters, cartoon faces
- Comic Sans, Fredoka, Baloo or any rounded "kids" font
- "Yay!", "Oopsie!", or any babyish copy
- Pop-up tutorials or onboarding

Reference points: 1960s Ladybird books, the V&A's children's galleries.

## Audio

- Use the Web Speech API (`speechSynthesis`), whole words only, preferring an `en-GB` voice. Rate 0.85.
- Before speaking, check `/audio/{word}.mp3`. If it exists, play that instead. This is the slot for recorded clips later.
- If no voice is available (some offline devices), hide the play button and show the word only. Never show a broken button.

## Offline and low-connectivity requirements

- Static site, no backend, no runtime network calls, no analytics, no cookies.
- Fonts and all assets self-hosted. Total transfer under 400 KB gzipped, excluding optional audio.
- A service worker caches everything on first load so the site works with no connection afterwards.
- Must run on a 2018-era school iPad and a low-end Chromebook. Test at 4x CPU throttle in Chrome DevTools.

## Tech stack

- Vite, TypeScript, no UI framework. SVG for all drawing.
- Vitest for tests. Playwright for one end-to-end smoke test.
- Deploy to GitHub Pages via a GitHub Actions workflow.

## Repository layout

```
sound-garden/
  BRIEF.md
  README.md
  src/
    main.ts
    garden.ts        garden view
    plant.ts         branch and flower view
    wordcard.ts      beads and audio
    sort.ts          "Which branch?" activity
    audio.ts         recorded clip, then speech, then hidden
    draw/            SVG plant, branch and flower generators
    data/
      plants/ai.json
      plants/ee.json (stub) ... oo-short.json (stub)
      allowed-words.txt
  scripts/
    validate-data.ts
    audit-with-claude.ts   optional, dev-time only
  public/
    audio/               empty, with a README on clip format
    fonts/
  tests/
  .github/workflows/deploy.yml
```

## Evals

Three layers, because correctness is the whole credibility of the product.

1. **Data validator (`npm run validate`, runs in CI, blocks deploy):** enforces the five data rules above.
2. **Unit and end-to-end tests:** bead rendering for normal and split digraphs; audio fallback order; keyboard path from garden to word card and back; offline load after first visit.
3. **Claude audit (`npm run audit`, optional, dev-time only, needs an API key):** sends each word and its segmentation to Claude with a rubric (is the segmentation correct for southern British English, is the word suitable for a 5-year-old, is the word decodable at Phase 5). Writes `audit-report.md` with any disagreements. A human decides every disagreement; the script never edits data.

Then a **human check:** one phonics lead or Year 1 teacher reviews the /ai/ plant before anything is shown to a school.

## Milestones

| # | Milestone | Done when |
|---|---|---|
| 1 | Data and validator | ai.json passes `npm run validate`; a deliberately broken fixture fails it |
| 2 | Word card | Beads render correctly for "rain", "cake" and "eight"; audio plays or hides cleanly |
| 3 | Plant view | All 5 branches open and close by touch and keyboard |
| 4 | Garden view | /ai/ plus 5 seedlings; zoom in and out works |
| 5 | Which branch? | Works with no score or failure state |
| 6 | Offline and deploy | Lighthouse PWA offline check passes; live on GitHub Pages |
| 7 | Audit | `audit-report.md` generated and reviewed |

## Definition of done for the MVP

- A 5-year-old can find "cake", hear it, and see that a-e makes the /ai/ sound, without adult help after a one-line explanation.
- A phonics lead finds no errors in the /ai/ data.
- It works in airplane mode after one visit.
- Adding /ee/ is a JSON file and nothing else.

## Next phases (do not build now)

1. Plants 2 to 6 with data and audit
2. Recorded phoneme and word clips (around 50, one afternoon with a quiet room)
3. Galaxy view of the same data for children who prefer space
4. Teacher page: printable plant posters and a short lesson guide
