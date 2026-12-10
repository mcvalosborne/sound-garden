/**
 * Word audio, in this order:
 *   1. a recorded clip at /audio/{word}.mp3, if one exists
 *   2. speech synthesis with an English voice (en-GB preferred), rate 0.85
 *   3. nothing: the caller hides the play button
 *
 * Whole words only. Never speak an isolated phoneme.
 *
 * The decision is made when a card opens, not when the button is pressed,
 * so the button only appears if it will work, and the press itself can
 * speak straight away (iOS only allows speech inside the tap handler).
 */

export const SPEECH_RATE = 0.85;

export interface VoiceLike {
  lang: string;
  name: string;
  localService: boolean;
}

export interface SpeechLike {
  getVoices(): VoiceLike[];
  speak(u: unknown): void;
  cancel(): void;
  addEventListener(type: 'voiceschanged', fn: () => void): void;
  removeEventListener(type: 'voiceschanged', fn: () => void): void;
}

export interface UtteranceLike {
  text: string;
  lang: string;
  rate: number;
  voice: VoiceLike | null;
}

export interface AudioEnv {
  baseUrl: string;
  /** Recorded voice folder, e.g. "lily". */
  voice: string;
  online: boolean;
  fetch: (url: string, init: { method: string }) => Promise<{ ok: boolean; headers: { get(name: string): string | null } }>;
  speech?: SpeechLike;
  makeUtterance: (text: string) => UtteranceLike;
  makeClip: (src: string) => { play(): Promise<void> };
  /** How long to wait for voices to load before giving up. */
  voiceTimeoutMs?: number;
}

export type Speaker =
  | { kind: 'clip'; play(): void }
  | { kind: 'speech'; play(): void }
  | { kind: 'none' };

/**
 * Pick the best voice for British English words. Offline, voices that need
 * the network are skipped, because they fail silently.
 */
export function chooseVoice(voices: VoiceLike[], online: boolean): VoiceLike | undefined {
  const usable = voices.filter((v) => online || v.localService);
  const lang = (v: VoiceLike) => v.lang.replace('_', '-').toLowerCase();
  const rank = (v: VoiceLike) => {
    const l = lang(v);
    if (l === 'en-gb') return v.localService ? 0 : 1;
    if (l.startsWith('en')) return v.localService ? 2 : 3;
    return -1;
  };
  return usable
    .filter((v) => rank(v) >= 0)
    .sort((a, b) => rank(a) - rank(b))[0];
}

/** Voices load late in some browsers. Wait for them, briefly. */
export function loadVoices(speech: SpeechLike, timeoutMs: number): Promise<VoiceLike[]> {
  const now = speech.getVoices();
  if (now.length > 0) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      speech.removeEventListener('voiceschanged', done);
      resolve(speech.getVoices());
    };
    const timer = setTimeout(done, timeoutMs);
    speech.addEventListener('voiceschanged', done);
  });
}

/**
 * Recorded voices, one folder each under public/audio/. The first is the
 * default. Keep in step with APP_VOICES in scripts/voice.ts.
 */
export const VOICES = ["lily", "george"] as const;
export type VoiceName = (typeof VOICES)[number];
const VOICE_KEY = "sound-garden-voice";

/**
 * Which recorded voice to use. A teacher can switch with ?voice=george in
 * the address; the choice is remembered on this device. There is no
 * control for it on screen, so children always hear one steady voice.
 */
export function chooseVoiceName(search: string, stored: string | null): VoiceName {
  const asked = new URLSearchParams(search).get("voice")?.toLowerCase() ?? null;
  for (const v of [asked, stored]) {
    if (v && (VOICES as readonly string[]).includes(v)) return v as VoiceName;
  }
  return VOICES[0];
}

/** Read the voice from the address or this device, and remember a new choice. */
export function currentVoiceName(): VoiceName {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(VOICE_KEY);
  } catch {
    // Storage can be blocked; the default voice still works.
  }
  const voice = chooseVoiceName(location.search, stored);
  if (voice !== stored) {
    try {
      localStorage.setItem(VOICE_KEY, voice);
    } catch {
      // Not remembered, but still used for this visit.
    }
  }
  return voice;
}

export function clipUrl(baseUrl: string, voice: string, word: string): string {
  return `${baseUrl}audio/${voice}/${encodeURIComponent(word.toLowerCase())}.mp3`;
}

async function clipExists(env: AudioEnv, src: string): Promise<boolean> {
  try {
    const res = await env.fetch(src, { method: 'HEAD' });
    // Dev servers answer missing files with index.html, so check the type too.
    return res.ok && (res.headers.get('content-type') ?? '').startsWith('audio/');
  } catch {
    return false;
  }
}

export async function prepareWord(word: string, env: AudioEnv): Promise<Speaker> {
  const voice = env.speech
    ? chooseVoice(await loadVoices(env.speech, env.voiceTimeoutMs ?? 1500), env.online)
    : undefined;

  const speak = voice && env.speech
    ? () => {
        const speech = env.speech!;
        const u = env.makeUtterance(word);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = SPEECH_RATE;
        speech.cancel();
        speech.speak(u);
      }
    : undefined;

  const src = clipUrl(env.baseUrl, env.voice, word);
  if (await clipExists(env, src)) {
    return {
      kind: 'clip',
      play: () => {
        env.makeClip(src).play().catch(() => speak?.());
      },
    };
  }
  if (speak) return { kind: 'speech', play: speak };
  return { kind: 'none' };
}

/** The real browser environment. */
export function browserEnv(): AudioEnv {
  const speech =
    typeof window !== 'undefined' && 'speechSynthesis' in window
      ? (window.speechSynthesis as unknown as SpeechLike)
      : undefined;
  return {
    baseUrl: import.meta.env.BASE_URL,
    voice: currentVoiceName(),
    online: navigator.onLine,
    fetch: (url, init) => fetch(url, init),
    speech,
    makeUtterance: (text) => new SpeechSynthesisUtterance(text) as unknown as UtteranceLike,
    makeClip: (src) => new Audio(src),
  };
}
