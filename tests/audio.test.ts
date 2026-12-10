import { describe, expect, it, vi } from 'vitest';
import { chooseVoice, chooseVoiceName, clipUrl, prepareWord, SPEECH_RATE, type AudioEnv, type VoiceLike } from '../src/audio.ts';

const gb: VoiceLike = { lang: 'en-GB', name: 'Daniel', localService: true };
const gbRemote: VoiceLike = { lang: 'en-GB', name: 'Google UK English Female', localService: false };
const us: VoiceLike = { lang: 'en-US', name: 'Samantha', localService: true };
const fr: VoiceLike = { lang: 'fr-FR', name: 'Thomas', localService: true };

function fakeEnv(opts: { clip?: boolean; clipFails?: boolean; voices?: VoiceLike[]; online?: boolean; noSpeech?: boolean }) {
  const spoken: { text: string; rate: number; lang: string; voice: VoiceLike | null }[] = [];
  const clipsPlayed: string[] = [];
  const env: AudioEnv = {
    baseUrl: './',
    voice: 'lily',
    online: opts.online ?? true,
    voiceTimeoutMs: 5,
    fetch: vi.fn(async () => ({
      ok: !!opts.clip,
      headers: { get: () => (opts.clip ? 'audio/mpeg' : 'text/html') },
    })),
    speech: opts.noSpeech
      ? undefined
      : {
          getVoices: () => opts.voices ?? [],
          speak: (u) => spoken.push(u as (typeof spoken)[number]),
          cancel: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
        },
    makeUtterance: (text) => ({ text, lang: '', rate: 1, voice: null }),
    makeClip: (src) => ({
      play: () => {
        clipsPlayed.push(src);
        return opts.clipFails ? Promise.reject(new Error('blocked')) : Promise.resolve();
      },
    }),
  };
  return { env, spoken, clipsPlayed };
}

describe('voice choice', () => {
  it('prefers a local en-GB voice', () => expect(chooseVoice([us, gbRemote, gb, fr], true)).toBe(gb));
  it('takes a network en-GB voice over en-US when online', () => expect(chooseVoice([us, gbRemote], true)).toBe(gbRemote));
  it('skips network voices when offline', () => expect(chooseVoice([us, gbRemote], false)).toBe(us));
  it('accepts en_GB written with an underscore', () =>
    expect(chooseVoice([us, { ...gb, lang: 'en_GB' }], true)?.name).toBe('Daniel'));
  it('never uses a non-English voice', () => expect(chooseVoice([fr], true)).toBeUndefined());
});

describe('fallback order', () => {
  it('1. a recorded clip wins when it exists', async () => {
    const { env, spoken, clipsPlayed } = fakeEnv({ clip: true, voices: [gb] });
    const s = await prepareWord('Cake', env);
    expect(s.kind).toBe('clip');
    if (s.kind !== 'none') s.play();
    expect(clipsPlayed).toEqual(['./audio/lily/cake.mp3']);
    expect(spoken).toEqual([]);
    expect(env.fetch).toHaveBeenCalledWith('./audio/lily/cake.mp3', { method: 'HEAD' });
  });

  it('1b. if the clip will not play, falls back to speech', async () => {
    const { env, spoken } = fakeEnv({ clip: true, clipFails: true, voices: [gb] });
    const s = await prepareWord('cake', env);
    if (s.kind !== 'none') s.play();
    await new Promise((r) => setTimeout(r, 0));
    expect(spoken.map((u) => u.text)).toEqual(['cake']);
  });

  it('2. no clip: speaks the whole word in en-GB at rate 0.85', async () => {
    const { env, spoken } = fakeEnv({ voices: [us, gb] });
    const s = await prepareWord('rain', env);
    expect(s.kind).toBe('speech');
    if (s.kind !== 'none') s.play();
    expect(spoken).toEqual([{ text: 'rain', rate: SPEECH_RATE, lang: 'en-GB', voice: gb }]);
    expect(SPEECH_RATE).toBe(0.85);
  });

  it('2b. a dev-server HTML page at the clip URL does not count as a clip', async () => {
    const { env } = fakeEnv({ voices: [gb] });
    (env.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true, headers: { get: () => 'text/html' } });
    expect((await prepareWord('rain', env)).kind).toBe('speech');
  });

  it('3. no clip and no English voice: none, so the button is hidden', async () => {
    expect((await prepareWord('rain', fakeEnv({ voices: [fr] }).env)).kind).toBe('none');
  });

  it('3b. no speech API at all: none', async () => {
    expect((await prepareWord('rain', fakeEnv({ noSpeech: true }).env)).kind).toBe('none');
  });

  it('3c. offline with only a network voice: none', async () => {
    expect((await prepareWord('rain', fakeEnv({ voices: [gbRemote], online: false }).env)).kind).toBe('none');
  });

  it('a failed clip lookup (offline) is not an error', async () => {
    const { env } = fakeEnv({ voices: [gb] });
    (env.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new TypeError('offline'));
    expect((await prepareWord('rain', env)).kind).toBe('speech');
  });

  it('clip URLs are lowercase and in the voice folder', () =>
    expect(clipUrl('./', 'george', 'May')).toBe('./audio/george/may.mp3'));
});

describe('recorded voice choice', () => {
  it('defaults to Lily', () => expect(chooseVoiceName('', null)).toBe('lily'));
  it('?voice=george switches to George', () => expect(chooseVoiceName('?voice=george', null)).toBe('george'));
  it('ignores case in the address', () => expect(chooseVoiceName('?voice=George', null)).toBe('george'));
  it('remembers a choice made on an earlier visit', () => expect(chooseVoiceName('', 'george')).toBe('george'));
  it('?voice=lily switches back', () => expect(chooseVoiceName('?voice=lily', 'george')).toBe('lily'));
  it('ignores unknown voices', () => {
    expect(chooseVoiceName('?voice=robot', null)).toBe('lily');
    expect(chooseVoiceName('', 'robot')).toBe('lily');
  });
});
