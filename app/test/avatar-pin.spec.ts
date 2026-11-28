// An admin's pick among namesakes (吳宗憲: the politician, not the better-known
// entertainer) replaces the person and their photos, and later runs keep it.
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { processTag } from '../src/avatars/run.ts';
import { createDb, type Db } from '../src/db/client.ts';
import { tagAvatarCandidates, tagPeople, tagPictureVotes } from '../src/db/schema.ts';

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
const stubs = vi.hoisted(() => ({ findPerson: vi.fn(), personById: vi.fn() }));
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
  decode: vi.fn(async () => ({})),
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

  it('switches to the chosen person, shows their best photo and drops votes for the old photos', async () => {
    stubs.personById.mockResolvedValue(person('Q124293468', '中華民國政治人物', '政治人物'));
    expect(await processTag(db, tag, { qid: 'Q124293468' })).toMatchObject({ qid: 'Q124293468', status: 'chosen', kept: 1 });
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

  it('refuses an item that is not a person', async () => {
    stubs.personById.mockResolvedValueOnce(null);
    await expect(processTag(db, tag, { qid: 'Q1' })).rejects.toThrow('not a human');
    expect((await db.select().from(tagPeople))[0].wikidataId).toBe('Q124293468');
  });
});
