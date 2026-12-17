import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WordExpansionDB } from '../db/database';
import { seedInitialDatabaseIfEmpty } from '../data/curatedSeed';
import {
  importOxfordPackIntoDb,
  type OxfordPackPayload,
} from '../services/vocabPackService';

const SAMPLE_PACK: OxfordPackPayload = {
  packId: 'oxford-5000-cefr',
  name: 'Oxford 3000 & 5000 CEFR Core Lexicon',
  source: 'Oxford 3000 / 5000 Wordlist (CEFR A1–C1)',
  generatedAt: '2026-12-17T00:00:00.000Z',
  wordCount: 3,
  relationCount: 1,
  words: [
    {
      id: 'value',
      word: 'value',
      cefr: 'B1',
      ipa: '/ˈvæl.juː/',
      audioUrl: 'https://example.com/value.mp3',
      posList: ['noun', 'verb'],
      examples: ['What is the value of the prize?'],
      href: 'https://example.com/value',
    },
    {
      id: 'achieve',
      word: 'achieve',
      cefr: 'A2',
      ipa: '/əˈtʃiːv/',
      audioUrl: 'https://example.com/achieve.mp3',
      posList: ['verb'],
      examples: ['She finally achieved her ambition.'],
      href: 'https://example.com/achieve',
    },
    {
      id: 'achievement',
      word: 'achievement',
      cefr: 'C1',
      ipa: '/əˈtʃiːv.mənt/',
      audioUrl: 'https://example.com/achievement.mp3',
      posList: ['noun'],
      examples: ['It was a remarkable achievement.'],
      href: 'https://example.com/achievement',
      suffixes: ['-ment'],
    },
  ],
  relations: [
    ['achieve', 'achievement', 'suffix', 'achieve + suffix -ment'],
  ],
};

describe('Oxford 3000 / 5000 Pack Importer', () => {
  let testDb: WordExpansionDB;

  beforeEach(async () => {
    testDb = new WordExpansionDB(`PackTestDB-${Date.now()}-${Math.random()}`);
    await seedInitialDatabaseIfEmpty(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('imports Oxford 3000 (A1-B2 only) without overwriting existing curated Thai notes', async () => {
    const res = await importOxfordPackIntoDb(SAMPLE_PACK, 'oxford-3000', testDb);
    expect(res.wordsAdded).toBe(1); // achieve (A2) added; achievement (C1) excluded in 3000 tier
    expect(await testDb.words.get('achieve')).toBeDefined();
    expect(await testDb.words.get('achievement')).toBeUndefined();

    // Curated "value" keeps its original usageNotes and gains audioUrl non-destructively
    const val = await testDb.words.get('value');
    expect(val?.usageNotes).toContain('มูลค่าทางการเงิน');
    expect(val?.audioUrl).toBe('https://example.com/value.mp3');
  });

  it('imports Oxford 5000 (A1-C1) including C1 words and morphological relations', async () => {
    const res = await importOxfordPackIntoDb(SAMPLE_PACK, 'oxford-5000', testDb);
    expect(res.wordsAdded).toBe(2); // achieve + achievement
    expect(res.relationsAdded).toBe(1);
    const rels = await testDb.relations.where('sourceWordId').equals('achieve').toArray();
    expect(rels.some((r) => r.targetWordId === 'achievement')).toBe(true);
  });
});
