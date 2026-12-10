# Recorded word clips

The word card and "Which branch?" play `audio/<voice>/<word>.mp3` if it exists, and fall back to the browser's speech voice if not.

## Voices

- `lily/`: the default
- `george/`: a teacher can switch to it with `?voice=george` in the address (and back with `?voice=lily`). The choice is remembered on that device. There is no on-screen control, so children always hear one steady voice.

## Making clips

The clips are made with ElevenLabs on a developer's machine, never by the app:

```bash
npm run voice -- words            # every word, both voices
npm run voice -- words lily       # one voice
```

This needs `ELEVENLABS_API_KEY` in `.env` (gitignored). Then open `audio-samples/review.html` and listen to every clip. **Delete any clip that sounds wrong**: that word falls back to the browser's voice.

## Format

- One file per word, lowercase file name: `cake.mp3`, `may.mp3`
- Whole words only, never isolated sounds (the script refuses anything not in the plant data)
- Southern British English, calm adult voice
- MP3, 44.1 kHz, 64 kbps, under 30 KB each (the current ones are 6 to 9 KB)
- No more than about 100 ms of silence before and after the word
