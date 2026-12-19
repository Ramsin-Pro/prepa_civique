import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Synthèse vocale quand Azure Speech ne répond pas, ou quand le même extrait est demandé deux fois en même temps.
// La base est remplacée par un cache en mémoire : ces tests n'ont besoin ni de PostgreSQL ni d'Azure.
process.env.AZURE_SPEECH_KEY = 'cle-de-test';
process.env.AZURE_SPEECH_REGION = 'francecentral';

const cache = new Map<string, Uint8Array>();
vi.mock('../../src/db.js', () => ({
  prisma: {
    speechClip: {
      findUnique: async ({ where }: { where: { hash: string } }) => (cache.has(where.hash) ? { audio: cache.get(where.hash) } : null),
      upsert: async ({ where, create }: { where: { hash: string }; create: { audio: Uint8Array } }) => {
        cache.set(where.hash, create.audio);
      },
    },
  },
}));

const { FAILURE_COOLDOWN_MS, resetSpeechFailures, speechClip } = await import('../../src/speech/azure.js');

const mp3 = () => new Response(new Uint8Array([1, 2, 3]), { status: 200 });

beforeEach(() => {
  cache.clear();
  resetSpeechFailures();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('synthèse vocale', () => {
  it('ne paie qu’une synthèse pour deux lectures simultanées du même extrait', async () => {
    let release: (value: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    vi.stubGlobal('fetch', fetchMock);

    const first = speechClip('Texte lu deux fois en même temps.');
    const second = speechClip('Texte lu deux fois en même temps.');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    release(mp3());
    const [a, b] = await Promise.all([first, second]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect([...a]).toEqual([1, 2, 3]);
    expect([...b]).toEqual([1, 2, 3]);
  });

  it('après une panne, répond tout de suite 503 sans rappeler Azure, puis réessaie passé le délai', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const fetchMock = vi.fn(async () => new Response('panne', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(speechClip('Premier texte.')).rejects.toMatchObject({ status: 503, code: 'speech_unavailable' });
    await expect(speechClip('Deuxième texte.')).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + FAILURE_COOLDOWN_MS + 1);
    fetchMock.mockImplementation(async () => mp3());
    expect([...(await speechClip('Deuxième texte.'))]).toEqual([1, 2, 3]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sert un extrait en cache même pendant une panne', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mp3()));
    await speechClip('Texte déjà lu.');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('panne', { status: 500 })));
    await expect(speechClip('Autre texte.')).rejects.toMatchObject({ status: 503 });
    expect([...(await speechClip('Texte déjà lu.'))]).toEqual([1, 2, 3]);
  });
});
