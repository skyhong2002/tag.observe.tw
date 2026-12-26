import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import manifest from '../data/favicon-local.json' with { type: 'json' };
import { buildApp } from '../src/app.js';

const app = await buildApp({ tagDbUrl: null, uiOrigin: 'http://127.0.0.1:1' });
afterAll(() => app.close());

describe('media identity API', () => {
  it('serves the reviewed PNG without a browser, category or database', async () => {
    const result = await app.inject('/api/v1/media/udn/identity');
    expect(result.statusCode).toBe(200);
    const identity = result.json();
    expect(identity).toMatchObject({
      media: 'udn',
      name: '聯合新聞網',
      shortName: 'UDN',
      wordmark: null,
      icon: { width: 192, height: 192, format: 'image/png', revision: manifest.udn.revision, source: manifest.udn.source },
    });
    expect(identity).not.toHaveProperty('camp');
    const image = await app.inject(identity.icon.url);
    expect(image.statusCode).toBe(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['cache-control']).toContain('immutable');
    expect(image.rawPayload.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(createHash('sha256').update(image.rawPayload).digest('hex').slice(0, 12)).toBe(identity.icon.revision);
    const stale = await app.inject('/api/v1/media/udn/icon?v=outdated');
    expect(stale.statusCode).toBe(404);
    expect(stale.headers['cache-control']).toBe('no-store');
  });

  it('uses reviewed short names and falls back to the current name', async () => {
    for (const [id, shortName] of Object.entries({ tvbs: 'TVBS', ettoday: 'ETtoday', bbc: 'BBC 中文', cna: '中央社' })) {
      expect((await app.inject(`/api/v1/media/${id}/identity`)).json().shortName).toBe(shortName);
    }
  });

  it('rejects unknown, removed and blank catalog entries on both endpoints', async () => {
    for (const id of ['unknown-outlet', 'constructor', 'ctit', 'apple', '..%2Fudn']) {
      for (const path of ['identity', 'icon']) expect((await app.inject(`/api/v1/media/${id}/${path}`)).statusCode).toBe(404);
    }
  });
});
