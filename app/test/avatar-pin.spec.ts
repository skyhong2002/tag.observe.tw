// An admin's pick among namesakes (吳宗憲: the politician, not the better-known
// entertainer) replaces the person and their photos, and later runs keep it.
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { nearbyTerms, reviewNamesakes } from '../src/avatars/namesake-review.ts';
import { addPhoto, processTag } from '../src/avatars/run.ts';
import { namesakeCandidates } from '../src/avatars/wikidata.ts';
import { createDb, type Db } from '../src/db/client.ts';
import { articles, articleTags, tagAvatarCandidates, tagPeople, tagPeopleLog, tagPictureVotes } from '../src/db/schema.ts';
import { applyVotes } from '../src/pictures/votes.ts';

const facts = (occupation: string) => ({ citizenship: ['中華民國'], occupations: [occupation], parties: [], positions: [] });
const person = (qid: string, description: string, occupation: string) => ({
  qid,
  label: '吳宗憲',
  description,
  facts: facts(occupation),
  photos: [],
  categories: [],
  namesakes: 0,
  aliasOnly: false,
});
const stubs = vi.hoisted(() => ({ findPerson: vi.fn(), personById: vi.fn(), decode: vi.fn(async () => ({})) }));
vi.mock('../src/avatars/wikidata.ts', async (original) => ({
  ...(await original<object>()),
  findPerson: stubs.findPerson,
  personById: stubs.personById,
  candidateFiles: async () => ['Legislator.jpg'],
  fileInfo: async (files: string[]) =>
    files.map((file) => ({
      file,
      pageUrl: `https://commons.wikimedia.org/wiki/File:${file}`,
      thumbUrl: 'x',
      license: 'CC BY 4.0',
      licenseUrl: null,
      artist: null,
    })),
  download: async () => Buffer.from('photo'),
}));
const face = new Float32Array([1]);
vi.mock('../src/avatars/vision.ts', async (original) => ({
  ...(await original<object>()),
  decode: stubs.decode,
  alignFace: () => ({}),
  embed: async () => face,
  cosine: () => 1,
}));
vi.mock('../src/avatars/portrait.ts', async (original) => ({
  ...(await original<object>()),
  inspect: async () => ({ verdict: 'ok', faces: [{}], main: {}, aligned: {}, embedding: face }),
  sameFace: () => true,
  sameShot: async () => false,
  // Under the automatic threshold: an unpinned run would wait for review.
  quality: () => ({ score: 0.3, parts: {} }),
  renderAvatar: async () => Buffer.from('sketch'),
}));

const url = process.env.TEST_DB_URL;
const tag = '吳宗憲';

it('counts only terms fully inside the 15 characters on either side of each mention', () => {
  expect(nearbyTerms(tag, `立委${'字'.repeat(14)}${tag}，${tag}${'字'.repeat(13)}歌手`, ['立委', '歌手'])).toEqual(['歌手']);
});

it('reads labels only for exact human matches, including aliases behind a non-person', async () => {
  const claim = (id: string) => [{ mainsnak: { datavalue: { value: { id } } } }];
  const search = ['Q1', 'Q2', 'Q3'].map((id) => ({
    id,
    match: { type: id === 'Q2' ? 'alias' : 'label', text: id === 'Q3' ? tag + '甲' : tag },
  }));
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ search }))
    .mockResolvedValueOnce(
      Response.json({
        entities: {
          Q1: { id: 'Q1', claims: { P31: claim('Q9') } },
          Q2: { id: 'Q2', claims: { P31: claim('Q5'), P39: claim('Q4') }, descriptions: { zh: { value: '政治人物' } } },
        },
      }),
    )
    .mockResolvedValueOnce(Response.json({ entities: { Q4: { labels: { 'zh-tw': { value: '立法委員' } } } } }));
  vi.stubGlobal('fetch', fetch);
  try {
    expect(await namesakeCandidates(tag)).toEqual([{ qid: 'Q2', description: '政治人物', terms: ['立法委員'] }]);
    expect(new URL(fetch.mock.calls[1][0]).searchParams.get('ids')).toBe('Q1|Q2');
    expect(new URL(fetch.mock.calls[2][0]).searchParams.get('ids')).toBe('Q4');
  } finally {
    vi.unstubAllGlobals();
  }
});

describe.skipIf(!url)('pin a namesake person (MariaDB)', () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeAll(async () => {
    if (new URL(url!).pathname === '/tag_observe') throw Error('Refusing production database');
    ({ db, close } = createDb(url));
    await migrate(db, { migrationsFolder: 'app/src/db/migrations' });
    for (const table of ['tag_people', 'tag_avatar_candidates', 'tag_picture_votes']) await db.execute(sql.raw(`TRUNCATE TABLE ${table}`));
    await db
      .insert(tagPeople)
      .values({ tag, wikidataId: 'Q697458', label: '吳宗憲', status: 'chosen', shownRank: 1, checkedAt: new Date(0) });
    await db.insert(tagAvatarCandidates).values({
      tag,
      rank: 1,
      file: 'Jacky Wu.jpg',
      pageUrl: '',
      score: 1,
      scores: {},
      verdict: 'ok',
      image: Buffer.from('old'),
    });
    await db.insert(tagPictureVotes).values({ tag, kind: 'avatar', userId: 1, rank: 1, at: new Date() });
  });
  afterAll(async () => {
    await close?.();
  });

  it('checks a photo-locked tag against nearby terms without changing its identity, portrait or votes', async () => {
    const publishedAt = new Date();
    const title = `立委${tag}出席${'字'.repeat(16)}歌手`;
    const [{ id }] = await db
      .insert(articles)
      .values({
        media: 'cna',
        publishedAt,
        crawledAt: publishedAt,
        url: 'https://example.com/namesake',
        title,
        summary: tag + '藍營',
        tags: [tag],
      })
      .$returningId();
    try {
      await db.insert(articleTags).values({ articleId: id, tag, publishedAt });
      const result = await reviewNamesakes(db, tag, async () => [
        { qid: 'Q697458', description: '藝人', terms: ['歌手'] },
        { qid: 'Q124293468', description: '政治人物', terms: ['立法委員', '中國國民黨'] },
      ]);
      expect(result).toMatchObject({
        current: 'Q697458',
        photoStatus: 'chosen',
        candidates: [{ matchedArticles: 0 }, { matchedArticles: 1, examples: [{ id, title, titleHits: ['立委'], summaryHits: ['藍營'] }] }],
      });
      expect((await db.select().from(tagPeople))[0]).toMatchObject({ wikidataId: 'Q697458', shownRank: 1, status: 'chosen' });
      expect(await db.select().from(tagPictureVotes)).toHaveLength(1);
    } finally {
      await db.delete(articleTags).where(eq(articleTags.articleId, id));
      await db.delete(articles).where(eq(articles.id, id));
    }
  });

  it('switches to the chosen person, shows their best photo and drops votes for the old photos', async () => {
    stubs.personById.mockResolvedValue(person('Q124293468', '中華民國政治人物', '政治人物'));
    expect(await processTag(db, tag, { qid: 'Q124293468' })).toMatchObject({ qid: 'Q124293468', status: 'chosen', kept: 1 });
    const lookup = vi.fn();
    expect(await reviewNamesakes(db, tag, lookup)).toMatchObject({ skipped: 'pinned' });
    expect(lookup).not.toHaveBeenCalled();
    expect(stubs.personById).toHaveBeenCalledWith('Q124293468', tag);
    expect(stubs.findPerson).not.toHaveBeenCalled();
    const [row] = await db.select().from(tagPeople).where(eq(tagPeople.tag, tag));
    expect(row).toMatchObject({ wikidataId: 'Q124293468', description: '中華民國政治人物', status: 'chosen', shownRank: 1 });
    expect(row.note).toMatch(/^管理員指定 Q124293468/);
    expect(await db.select({ file: tagAvatarCandidates.file }).from(tagAvatarCandidates)).toEqual([{ file: 'Legislator.jpg' }]);
    expect(await db.select().from(tagPictureVotes)).toHaveLength(0);
  });

  it('keeps the pinned person on forced reruns instead of searching again', async () => {
    stubs.findPerson.mockResolvedValue(person('Q697458', '台灣藝人，主持人', '電視主持'));
    expect(await processTag(db, tag)).toMatchObject({ status: 'chosen', skipped: true });
    expect(await processTag(db, tag, { force: true })).toMatchObject({ qid: 'Q124293468', status: 'chosen' });
    expect(stubs.findPerson).not.toHaveBeenCalled();
    expect((await db.select().from(tagPeople))[0].wikidataId).toBe('Q124293468');
  });

  it('preserves a fresh admin confirmation even if the same rank is selected', async () => {
    const reviewedAt = new Date('2026-12-01T12:00:00Z');
    stubs.personById.mockImplementationOnce(async () => {
      await db.update(tagPeople).set({ reviewedAt }).where(eq(tagPeople.tag, tag));
      return person('Q124293468', '政治人物', '立委');
    });
    expect(await processTag(db, tag, { force: true })).toMatchObject({ skipped: true, status: 'chosen' });
    expect((await db.select().from(tagPeople))[0].reviewedAt).toEqual(reviewedAt);
  });

  it('keeps a confirmation of the same rank within the same database second', async () => {
    const at = new Date('2026-12-01T12:00:00Z');
    const email = 'admin@example.com';
    await db.update(tagPeople).set({ reviewedAt: at, reviewedBy: email }).where(eq(tagPeople.tag, tag));
    stubs.personById.mockImplementationOnce(async () => {
      // Reconfirming the same photo changes only the log, not the second-precision person row.
      await db.insert(tagPeopleLog).values({ tag, action: 'show', fromRank: 1, toRank: 1, email, at });
      return person('Q124293468', '政治人物', '立委');
    });
    expect(await processTag(db, tag, { force: true })).toMatchObject({ skipped: true, status: 'chosen' });
    expect((await db.select().from(tagPeople))[0]).toMatchObject({ reviewedAt: at, reviewedBy: email });
  });

  it('retains the person pin when a new admin portrait is selected', async () => {
    stubs.personById.mockImplementationOnce(async () => {
      await addPhoto(db, tag, Buffer.from('upload'), 'admin@example.com');
      return person('Q124293468', '政治人物', '立委');
    });
    expect(await processTag(db, tag, { force: true })).toMatchObject({ skipped: true, status: 'chosen' });
    const [row] = await db.select().from(tagPeople).where(eq(tagPeople.tag, tag));
    expect(row).toMatchObject({ shownRank: 2, status: 'chosen', note: '管理員指定 Q124293468' });
  });

  it('releasing the photo to voters does not release the person', async () => {
    await db.update(tagPeople).set({ status: 'voted', note: '管理員指定 Q124293468；舊紀錄' }).where(eq(tagPeople.tag, tag));
    await db.insert(tagPictureVotes).values({ tag, kind: 'avatar', userId: 1, rank: 1, at: new Date() });
    expect(await applyVotes(db, tag, 'avatar')).toBe(1);
    expect((await db.select().from(tagPeople))[0].note).toBe('管理員指定 Q124293468');
    expect(await processTag(db, tag, { force: true })).toMatchObject({ qid: 'Q124293468' });
  });

  it('keeps the pin and photos if a later lookup cannot resolve the pinned item', async () => {
    stubs.personById.mockResolvedValueOnce(null);
    await expect(processTag(db, tag, { force: true })).rejects.toThrow('Q124293468');
    expect((await db.select().from(tagPeople))[0].wikidataId).toBe('Q124293468');
    expect(await db.select().from(tagAvatarCandidates)).toHaveLength(1);
  });

  it('discards a late lookup when a different person was pinned with the same status', async () => {
    stubs.personById.mockImplementationOnce(async () => {
      await db.update(tagPeople).set({ wikidataId: 'Q2', note: '管理員指定 Q2' }).where(eq(tagPeople.tag, tag));
      return person('Q124293468', '政治人物', '立委');
    });
    try {
      expect(await processTag(db, tag, { force: true })).toMatchObject({ skipped: true, status: 'chosen' });
      expect((await db.select().from(tagPeople))[0]).toMatchObject({ wikidataId: 'Q2', note: '管理員指定 Q2' });
    } finally {
      await db.update(tagPeople).set({ wikidataId: 'Q124293468', note: '管理員指定 Q124293468' }).where(eq(tagPeople.tag, tag));
    }
  });

  it.each([undefined, 123456])('rejects an upload processed for the previous person (reader %s)', async (userId) => {
    stubs.decode.mockImplementationOnce(async () => {
      await db.update(tagPeople).set({ wikidataId: 'Q2' }).where(eq(tagPeople.tag, tag));
      return {};
    });
    try {
      expect(await addPhoto(db, tag, Buffer.from('upload'), 'test@example.com', userId)).toMatchObject({
        error: '人物已變更，請重新確認照片',
      });
      expect(await db.select().from(tagAvatarCandidates)).toHaveLength(1);
    } finally {
      await db.update(tagPeople).set({ wikidataId: 'Q124293468' }).where(eq(tagPeople.tag, tag));
    }
  });

  it('refuses an item that is not a person', async () => {
    stubs.personById.mockResolvedValueOnce(null);
    await expect(processTag(db, tag, { qid: 'Q1' })).rejects.toThrow('not a human');
    expect((await db.select().from(tagPeople))[0].wikidataId).toBe('Q124293468');
  });
});
