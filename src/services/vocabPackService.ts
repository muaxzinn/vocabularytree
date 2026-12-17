import {
  buildRelationId,
  db,
  markDataMutated,
  normalizeWordId,
  type WordExpansionDB,
} from '../db/database';
import type {
  CEFRLevel,
  ExampleRecord,
  PartOfSpeech,
  RelationCategory,
  RelationRecord,
  RelationType,
  SenseRecord,
  WordRecord,
} from '../types/vocabulary';

export interface OxfordPackWord {
  id: string;
  word: string;
  cefr: CEFRLevel;
  ipa: string | null;
  audioUrl: string | null;
  posList: PartOfSpeech[];
  examples: string[];
  href: string | null;
  prefixes?: string[];
  suffixes?: string[];
  defs?: Array<[PartOfSpeech, string, string[]]>;
}

export interface OxfordPackPayload {
  packId: string;
  name: string;
  source: string;
  generatedAt: string;
  wordCount: number;
  relationCount: number;
  words: OxfordPackWord[];
  relations: Array<[string, string, string, string]>;
}

export type OxfordTier = 'oxford-3000' | 'oxford-5000';

export interface PackImportResult {
  tier: OxfordTier;
  wordsAdded: number;
  wordsUpdated: number;
  sensesAdded: number;
  relationsAdded: number;
  examplesAdded: number;
  totalWordsInDb: number;
}

type CompactDictEntry = Array<[PartOfSpeech, string, string | null, string[]]>;
type CompactDictShard = Record<string, CompactDictEntry>;

const OXFORD_3000_LEVELS = new Set<CEFRLevel>(['A1', 'A2', 'B1', 'B2']);
const BASE_SEED_FLAG_KEY = 'word_expansion_oxford5000_enriched_v2';
const WORDSET_SOURCE = 'Wordset Open English Dictionary (WordNet)';

// In-memory cache for loaded A-Z dictionary shards (instant repeat lookups)
const shardMemoryCache = new Map<string, CompactDictShard>();

function getAppBasePath(): string {
  const baseUrl = import.meta.env.BASE_URL || './';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

export async function fetchOxfordPackJson(): Promise<OxfordPackPayload> {
  const res = await fetch(`${getAppBasePath()}data/oxford-5000-pack.json`);
  if (!res.ok) {
    throw new Error(`ไม่สามารถโหลดไฟล์ชุดคำศัพท์ได้ (HTTP ${res.status})`);
  }
  return (await res.json()) as OxfordPackPayload;
}

/**
 * Load a single letter shard (a-z) from the 108,094-word local offline Wordset dictionary.
 */
async function loadDictShard(letter: string): Promise<CompactDictShard | null> {
  const ch = letter.toLowerCase();
  if (!/^[a-z]$/.test(ch)) return null;
  if (shardMemoryCache.has(ch)) return shardMemoryCache.get(ch)!;

  try {
    const res = await fetch(`${getAppBasePath()}data/dict/${ch}.json`);
    if (!res.ok) return null;
    const shard = (await res.json()) as CompactDictShard;
    shardMemoryCache.set(ch, shard);
    return shard;
  } catch {
    return null;
  }
}

/**
 * Search any of the 108,094 English words in the local A-Z Wordset/WordNet shards
 * and persist its definitions, examples, and verified synonyms into IndexedDB.
 */
export async function lookupAndImportFromLocalDictShard(
  rawWord: string,
  database: WordExpansionDB = db,
): Promise<boolean> {
  const id = normalizeWordId(rawWord);
  if (!id || !/^[a-z]/.test(id)) return false;

  const shard = await loadDictShard(id[0]);
  if (!shard || !shard[id]) return false;

  const meanings = shard[id];
  const now = new Date().toISOString();
  const existingWord = await database.words.get(id);
  const existingSenses = await database.senses.where('wordId').equals(id).toArray();

  const wordRecord: WordRecord = existingWord
    ? {
        ...existingWord,
        sources: existingWord.sources.some((s) => s.name === WORDSET_SOURCE)
          ? existingWord.sources
          : [
              ...existingWord.sources,
              { name: WORDSET_SOURCE, reliability: 'verified', fetchedAt: now },
            ],
        updatedAt: now,
      }
    : {
        id,
        word: id,
        ipa: null,
        pronunciation: null,
        audioUrl: null,
        wordOrigin: null,
        root: null,
        prefixes: [],
        suffixes: [],
        cefrLevel: 'Unknown',
        usageNotes: null,
        sources: [{ name: WORDSET_SOURCE, reliability: 'verified', fetchedAt: now }],
        reliability: 'verified',
        createdAt: now,
        updatedAt: now,
      };

  const newSenses: SenseRecord[] = [];
  const newExamples: ExampleRecord[] = [];
  const newRelations: RelationRecord[] = [];
  const stubWords = new Set<string>();

  meanings.forEach(([pos, def, example, synonyms], idx) => {
    const senseId = `ws-sense-${id}-${idx}`;
    const alreadyHasDef = existingSenses.some(
      (s) => s.definition.toLowerCase() === def.toLowerCase(),
    );
    if (!alreadyHasDef) {
      newSenses.push({
        id: senseId,
        wordId: id,
        partOfSpeech: pos,
        definition: def,
        thaiMeaning: null,
        synonyms,
        antonyms: [],
        collocations: [],
        wordForms: [],
        source: WORDSET_SOURCE,
        order: existingSenses.length + idx,
      });
    }

    if (example) {
      newExamples.push({
        id: `ws-ex-${id}-${idx}`,
        wordId: id,
        senseId,
        sentence: example,
        thaiTranslation: null,
        source: WORDSET_SOURCE,
      });
    }

    for (const syn of synonyms) {
      const targetId = normalizeWordId(syn);
      if (!targetId || targetId === id) continue;
      stubWords.add(targetId);
      newRelations.push({
        id: buildRelationId(id, 'synonym', targetId),
        sourceWordId: id,
        targetWordId: targetId,
        category: 'semantic',
        relationType: 'synonym',
        evidence: `WordNet/Wordset synonym of "${id}"`,
        source: WORDSET_SOURCE,
        reliability: 'verified',
        createdAt: now,
      });
    }
  });

  // Also discover verified morphological derivations within the same letter shard
  if (!id.includes(' ') && id.length >= 4) {
    const commonSuffixes = ['able', 'ation', 'ful', 'ing', 'ion', 'ive', 'less', 'ly', 'ment', 'ness', 'ous'];
    const stem = id.endsWith('e') ? id.slice(0, -1) : id;
    for (const suf of commonSuffixes) {
      for (const candidate of [`${id}${suf}`, `${stem}${suf}`]) {
        if (candidate !== id && shard[candidate]) {
          stubWords.add(candidate);
          newRelations.push({
            id: buildRelationId(id, 'suffix', candidate),
            sourceWordId: id,
            targetWordId: candidate,
            category: 'morphological',
            relationType: 'suffix',
            evidence: `${id} + suffix -${suf} (verified in Wordset)`,
            source: WORDSET_SOURCE,
            reliability: 'verified',
            createdAt: now,
          });
          break;
        }
      }
    }
  }

  await database.transaction(
    'rw',
    [
      database.words,
      database.senses,
      database.examples,
      database.relations,
      database.userSettings,
    ],
    async () => {
      await database.words.put(wordRecord);
      if (newSenses.length) await database.senses.bulkPut(newSenses);
      if (newExamples.length) await database.examples.bulkPut(newExamples);
      if (newRelations.length) await database.relations.bulkPut(newRelations);

      for (const targetId of stubWords) {
        const exists = await database.words.get(targetId);
        if (!exists) {
          await database.words.put({
            id: targetId,
            word: targetId,
            ipa: null,
            pronunciation: null,
            audioUrl: null,
            wordOrigin: null,
            root: null,
            prefixes: [],
            suffixes: [],
            cefrLevel: 'Unknown',
            usageNotes: null,
            sources: [{ name: WORDSET_SOURCE, reliability: 'verified', fetchedAt: now }],
            reliability: 'verified',
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      await markDataMutated(database);
    },
  );

  return true;
}

/**
 * Imports Oxford 3000 (A1-B2) or Oxford 5000 (A1-C1) + enriched Wordset definitions & relations into IndexedDB.
 * Preserves existing curated words, Thai meanings, and user notes without overwriting them.
 */
export async function importOxfordPackIntoDb(
  pack: OxfordPackPayload,
  tier: OxfordTier,
  database: WordExpansionDB = db,
): Promise<PackImportResult> {
  const now = new Date().toISOString();

  const selectedWords =
    tier === 'oxford-3000'
      ? pack.words.filter((w) => OXFORD_3000_LEVELS.has(w.cefr))
      : pack.words;

  const selectedIds = new Set(selectedWords.map((w) => w.id));

  const [existingWords, existingSenses, existingRelIdsArr, existingExampleIdsArr] =
    await Promise.all([
      database.words.toArray(),
      database.senses.toArray(),
      database.relations.toCollection().primaryKeys(),
      database.examples.toCollection().primaryKeys(),
    ]);

  const existingWordMap = new Map(existingWords.map((w) => [w.id, w]));
  const wordsWithSenses = new Set(existingSenses.map((s) => s.wordId));
  const existingRelIds = new Set(existingRelIdsArr);
  const existingExampleIds = new Set(existingExampleIdsArr);

  const wordsToPut: WordRecord[] = [];
  const sensesToPut: SenseRecord[] = [];
  const examplesToPut: ExampleRecord[] = [];
  const relationsToPut: RelationRecord[] = [];

  let wordsAdded = 0;
  let wordsUpdated = 0;

  for (const item of selectedWords) {
    const existing = existingWordMap.get(item.id);
    if (!existing) {
      wordsAdded++;
      wordsToPut.push({
        id: item.id,
        word: item.word,
        ipa: item.ipa,
        pronunciation: null,
        audioUrl: item.audioUrl,
        wordOrigin: null,
        root: null,
        prefixes: item.prefixes ?? [],
        suffixes: item.suffixes ?? [],
        cefrLevel: item.cefr,
        usageNotes: null,
        sources: [
          {
            name: pack.source,
            url: item.href ?? undefined,
            reliability: 'verified',
            fetchedAt: now,
          },
        ],
        reliability: 'verified',
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const needsPatch =
        (!existing.ipa && item.ipa) ||
        (!existing.audioUrl && item.audioUrl) ||
        (existing.cefrLevel === 'Unknown' && item.cefr !== 'Unknown');

      if (needsPatch) {
        wordsUpdated++;
        wordsToPut.push({
          ...existing,
          ipa: existing.ipa ?? item.ipa,
          audioUrl: existing.audioUrl ?? item.audioUrl,
          cefrLevel:
            existing.cefrLevel === 'Unknown' ? item.cefr : existing.cefrLevel,
          updatedAt: now,
        });
      }
    }

    // Add Wordset English definitions if this word doesn't already have curated senses
    if (item.defs && item.defs.length > 0 && !wordsWithSenses.has(item.id)) {
      item.defs.forEach(([pos, definition, synonyms], idx) => {
        sensesToPut.push({
          id: `ox-sense-${item.id}-${idx}`,
          wordId: item.id,
          partOfSpeech: pos,
          definition,
          thaiMeaning: null,
          synonyms: synonyms ?? [],
          antonyms: [],
          collocations: [],
          wordForms: [],
          source: WORDSET_SOURCE,
          order: idx,
        });
      });
    }

    // Add real example sentences without duplicating
    item.examples.forEach((sentence, idx) => {
      const exId = `ox-ex-${item.id}-${idx}`;
      if (!existingExampleIds.has(exId)) {
        examplesToPut.push({
          id: exId,
          wordId: item.id,
          senseId: null,
          sentence,
          thaiTranslation: null,
          source: pack.source,
        });
      }
    });
  }

  // Import morphological + WordNet synonym relations where both endpoints are in selected tier
  for (const [source, target, rawType, evidence] of pack.relations) {
    if (!selectedIds.has(source) || !selectedIds.has(target)) continue;
    let category: RelationCategory = 'morphological';
    let relType: RelationType = 'suffix';
    if (rawType === 'prefix') {
      category = 'morphological';
      relType = 'prefix';
    } else if (rawType === 'synonym') {
      category = 'semantic';
      relType = 'synonym';
    }
    const relId = buildRelationId(source, relType, target);
    if (!existingRelIds.has(relId)) {
      relationsToPut.push({
        id: relId,
        sourceWordId: source,
        targetWordId: target,
        category,
        relationType: relType,
        evidence,
        source: rawType === 'synonym' ? WORDSET_SOURCE : pack.source,
        reliability: 'verified',
        createdAt: now,
      });
    }
  }

  await database.transaction(
    'rw',
    [
      database.words,
      database.senses,
      database.examples,
      database.relations,
      database.userSettings,
    ],
    async () => {
      if (wordsToPut.length) await database.words.bulkPut(wordsToPut);
      if (sensesToPut.length) await database.senses.bulkPut(sensesToPut);
      if (examplesToPut.length) await database.examples.bulkPut(examplesToPut);
      if (relationsToPut.length) await database.relations.bulkPut(relationsToPut);
      await markDataMutated(database);
    },
  );

  const totalWordsInDb = await database.words.count();

  return {
    tier,
    wordsAdded,
    wordsUpdated,
    sensesAdded: sensesToPut.length,
    relationsAdded: relationsToPut.length,
    examplesAdded: examplesToPut.length,
    totalWordsInDb,
  };
}

export async function loadAndImportOxfordPack(
  tier: OxfordTier,
  database: WordExpansionDB = db,
): Promise<PackImportResult> {
  const pack = await fetchOxfordPackJson();
  return importOxfordPackIntoDb(pack, tier, database);
}

/**
 * Automatically installs the enriched Oxford 5000 base lexicon (4,956 words + 4,836 definitions + 3,785 relations)
 * into IndexedDB on launch. Runs silently once per schema version without overwriting user data.
 */
export async function ensureOxfordBaseSeeded(
  database: WordExpansionDB = db,
): Promise<PackImportResult | null> {
  const alreadyFlagged =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem(BASE_SEED_FLAG_KEY) === '1';

  if (alreadyFlagged) {
    return null;
  }

  try {
    const result = await loadAndImportOxfordPack('oxford-5000', database);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BASE_SEED_FLAG_KEY, '1');
    }
    return result;
  } catch {
    // Gracefully skip in headless unit-test environments without static asset server
    return null;
  }
}
