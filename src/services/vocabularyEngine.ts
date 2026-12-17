import {
  buildRelationId,
  db,
  markDataMutated,
  normalizeWordId,
  type WordExpansionDB,
} from '../db/database';
import { lookupAndImportFromLocalDictShard } from './vocabPackService';
import type {
  ExampleRecord,
  PartOfSpeech,
  RelationCategory,
  RelationRecord,
  RelationType,
  SenseRecord,
  WordRecord,
} from '../types/vocabulary';

interface FreeDictionaryEntry {
  word: string;
  phonetic?: string;
  origin?: string;
  phonetics?: Array<{ text?: string; audio?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    definitions?: Array<{
      definition: string;
      example?: string;
      synonyms?: string[];
      antonyms?: string[];
    }>;
    synonyms?: string[];
    antonyms?: string[];
  }>;
}

interface DatamuseWord {
  word: string;
  score?: number;
  tags?: string[];
}

export interface WordBundle {
  word: WordRecord;
  senses: SenseRecord[];
  examples: ExampleRecord[];
  relations: RelationRecord[];
  fetchedOnline: boolean;
}

const VALID_POS: Set<string> = new Set([
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'phrase',
  'idiom',
  'phrasal verb',
]);

function mapPartOfSpeech(raw?: string): PartOfSpeech {
  const normalized = (raw || '').toLowerCase().trim();
  if (VALID_POS.has(normalized)) return normalized as PartOfSpeech;
  return 'other';
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function recordSearchHistory(
  query: string,
  wordId: string | null,
  database: WordExpansionDB = db,
): Promise<void> {
  const trimmed = query.trim();
  if (!trimmed) return;
  await database.searchHistory.put({
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    query: trimmed,
    wordId,
    searchedAt: new Date().toISOString(),
  });
}

export async function getWordBundleFromLocal(
  rawWord: string,
  database: WordExpansionDB = db,
): Promise<WordBundle | null> {
  const id = normalizeWordId(rawWord);
  if (!id) return null;
  const word = await database.words.get(id);
  if (!word) return null;

  const [senses, examples, outgoing, incoming] = await Promise.all([
    database.senses.where('wordId').equals(id).sortBy('order'),
    database.examples.where('wordId').equals(id).toArray(),
    database.relations.where('sourceWordId').equals(id).toArray(),
    database.relations.where('targetWordId').equals(id).toArray(),
  ]);

  const relMap = new Map<string, RelationRecord>();
  for (const r of [...outgoing, ...incoming]) {
    relMap.set(r.id, r);
  }

  return {
    word,
    senses,
    examples,
    relations: Array.from(relMap.values()),
    fetchedOnline: false,
  };
}

/**
 * Look up a word from local IndexedDB first; if missing (or forceOnline=true) and online,
 * fetch verified data from Free Dictionary API + Datamuse (WordNet) and persist locally.
 */
export async function lookupAndCacheWord(
  rawWord: string,
  options: { forceOnline?: boolean; database?: WordExpansionDB } = {},
): Promise<WordBundle | null> {
  const database = options.database ?? db;
  const id = normalizeWordId(rawWord);
  if (!id) return null;

  const existing = await getWordBundleFromLocal(id, database);
  if (existing && existing.senses.length > 0 && !options.forceOnline) {
    return existing;
  }

  // Check our 108,094-word local A-Z Wordset/WordNet dictionary shard (works 100% offline!)
  if (!options.forceOnline) {
    const importedFromShard = await lookupAndImportFromLocalDictShard(id, database);
    if (importedFromShard) {
      const fromShard = await getWordBundleFromLocal(id, database);
      if (fromShard) return fromShard;
    }
  }

  if (existing && !options.forceOnline) {
    return existing;
  }

  // Offline guard
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return existing;
  }

  const now = new Date().toISOString();
  const encoded = encodeURIComponent(id);

  // Fetch Free Dictionary API + Datamuse WordNet relations in parallel
  const [dictEntries, synList, antList, hypList, genList, homList, colList, trgList] =
    await Promise.all([
      fetchJsonWithTimeout<FreeDictionaryEntry[]>(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encoded}`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_syn=${encoded}&max=6`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_ant=${encoded}&max=4`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_spc=${encoded}&max=4`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_gen=${encoded}&max=4`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_hom=${encoded}&max=3`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_jjb=${encoded}&max=4`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_trg=${encoded}&max=4`,
      ),
    ]);

  const entry = dictEntries?.[0];
  const hasAnyOnlineData =
    Boolean(entry) ||
    Boolean(synList?.length) ||
    Boolean(antList?.length) ||
    Boolean(trgList?.length);

  if (!hasAnyOnlineData) {
    return existing;
  }

  const ipa =
    entry?.phonetic ||
    entry?.phonetics?.find((p) => p.text)?.text ||
    existing?.word.ipa ||
    null;
  const audioUrl =
    entry?.phonetics?.find((p) => p.audio && p.audio.startsWith('http'))?.audio ||
    existing?.word.audioUrl ||
    null;

  const sources = [...(existing?.word.sources ?? [])];
  if (entry && !sources.some((s) => s.name === 'Free Dictionary API')) {
    sources.push({
      name: 'Free Dictionary API',
      url: `https://api.dictionaryapi.dev/api/v2/entries/en/${encoded}`,
      reliability: 'api',
      fetchedAt: now,
    });
  }
  if (
    (synList?.length || antList?.length || hypList?.length || genList?.length) &&
    !sources.some((s) => s.name === 'Datamuse (WordNet)')
  ) {
    sources.push({
      name: 'Datamuse (WordNet)',
      url: `https://api.datamuse.com/words?ml=${encoded}`,
      reliability: 'api',
      fetchedAt: now,
    });
  }

  const wordRecord: WordRecord = {
    id,
    word: existing?.word.word ?? entry?.word ?? id,
    ipa,
    pronunciation: existing?.word.pronunciation ?? null,
    audioUrl,
    wordOrigin: existing?.word.wordOrigin ?? entry?.origin ?? null,
    root: existing?.word.root ?? null,
    prefixes: existing?.word.prefixes ?? [],
    suffixes: existing?.word.suffixes ?? [],
    cefrLevel: existing?.word.cefrLevel ?? 'Unknown',
    usageNotes: existing?.word.usageNotes ?? null,
    sources,
    reliability: existing?.word.reliability === 'verified' ? 'verified' : 'api',
    createdAt: existing?.word.createdAt ?? now,
    updatedAt: now,
  };

  const newSenses: SenseRecord[] = [];
  const newExamples: ExampleRecord[] = [];
  const newRelations: RelationRecord[] = [];
  const stubWordsToEnsure = new Set<string>();

  if (entry?.meanings) {
    let order = existing?.senses.length ?? 0;
    for (const meaning of entry.meanings) {
      const pos = mapPartOfSpeech(meaning.partOfSpeech);
      const defs = meaning.definitions?.slice(0, 3) ?? [];
      for (const def of defs) {
        const senseId = `api-sense-${id}-${pos}-${order}`;
        const syns = Array.from(
          new Set([...(meaning.synonyms ?? []), ...(def.synonyms ?? [])]),
        ).slice(0, 6);
        const ants = Array.from(
          new Set([...(meaning.antonyms ?? []), ...(def.antonyms ?? [])]),
        ).slice(0, 6);

        // Avoid duplicate identical definitions
        const alreadyHasDef = existing?.senses.some(
          (s) => s.definition.toLowerCase() === def.definition.toLowerCase(),
        );
        if (!alreadyHasDef) {
          newSenses.push({
            id: senseId,
            wordId: id,
            partOfSpeech: pos,
            definition: def.definition,
            thaiMeaning: null, // Never fabricate Thai translation without a verified source
            synonyms: syns,
            antonyms: ants,
            collocations: [],
            wordForms: [],
            source: 'Free Dictionary API',
            order: order++,
          });
        }

        if (def.example) {
          const exId = `api-ex-${id}-${order}`;
          const alreadyHasEx = existing?.examples.some(
            (e) => e.sentence.toLowerCase() === def.example?.toLowerCase(),
          );
          if (!alreadyHasEx) {
            newExamples.push({
              id: exId,
              wordId: id,
              senseId,
              sentence: def.example,
              thaiTranslation: null,
              source: 'Free Dictionary API',
            });
          }
        }
      }
    }
  }

  const pushDatamuseRelations = (
    list: DatamuseWord[] | null,
    category: RelationCategory,
    relationType: RelationType,
    evidencePrefix: string,
  ) => {
    if (!list) return;
    for (const item of list) {
      const targetId = normalizeWordId(item.word);
      if (!targetId || targetId === id || targetId.length < 2) continue;
      stubWordsToEnsure.add(targetId);
      newRelations.push({
        id: buildRelationId(id, relationType, targetId),
        sourceWordId: id,
        targetWordId: targetId,
        category,
        relationType,
        evidence: `${evidencePrefix} (Datamuse/WordNet score: ${item.score ?? 'N/A'})`,
        source: 'Datamuse (WordNet)',
        reliability: 'api',
        createdAt: now,
      });
    }
  };

  pushDatamuseRelations(synList, 'semantic', 'synonym', `Synonym of "${id}"`);
  pushDatamuseRelations(antList, 'semantic', 'antonym', `Antonym of "${id}"`);
  pushDatamuseRelations(hypList, 'lexical', 'hyponym', `More specific term (hyponym) of "${id}"`);
  pushDatamuseRelations(genList, 'lexical', 'hypernym', `Broader category (hypernym) of "${id}"`);
  pushDatamuseRelations(homList, 'lexical', 'homophone', `Homophone of "${id}"`);
  pushDatamuseRelations(colList, 'lexical', 'collocation', `Frequent collocation with "${id}"`);
  pushDatamuseRelations(trgList, 'semantic', 'contextual_relation', `Contextually associated with "${id}"`);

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

      // Ensure lightweight stub records exist for target words so graph expansion & inspection never break offline
      for (const targetId of stubWordsToEnsure) {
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
            sources: [
              {
                name: 'Datamuse (WordNet)',
                reliability: 'api',
                fetchedAt: now,
              },
            ],
            reliability: 'api',
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      await markDataMutated(database);
    },
  );

  const refreshed = await getWordBundleFromLocal(id, database);
  return refreshed ? { ...refreshed, fetchedOnline: true } : null;
}

/**
 * Retrieve direct relations for expanding a node in the graph, optionally fetching online if sparse.
 */
export async function getExpansionRelations(
  wordId: string,
  options: { allowOnlineFetch?: boolean; limit?: number; database?: WordExpansionDB } = {},
): Promise<RelationRecord[]> {
  const database = options.database ?? db;
  const id = normalizeWordId(wordId);
  const limit = options.limit ?? 12;

  let outgoing = await database.relations.where('sourceWordId').equals(id).toArray();

  if (outgoing.length < 3 && options.allowOnlineFetch !== false) {
    await lookupAndCacheWord(id, { forceOnline: true, database });
    outgoing = await database.relations.where('sourceWordId').equals(id).toArray();
  }

  // Prioritize morphological & grammar first, then semantic, then lexical
  const priority: Record<RelationCategory, number> = {
    morphological: 0,
    grammar: 1,
    semantic: 2,
    lexical: 3,
  };

  outgoing.sort((a, b) => priority[a.category] - priority[b.category]);
  return outgoing.slice(0, limit);
}

/**
 * Save user edits to a word (e.g. adding personal Thai meaning, usage notes, CEFR level).
 */
export async function updateWordDetails(
  wordId: string,
  patch: Partial<
    Pick<
      WordRecord,
      'ipa' | 'pronunciation' | 'wordOrigin' | 'root' | 'cefrLevel' | 'usageNotes' | 'prefixes' | 'suffixes'
    >
  >,
  database: WordExpansionDB = db,
): Promise<WordRecord | null> {
  const id = normalizeWordId(wordId);
  const existing = await database.words.get(id);
  if (!existing) return null;

  const updated: WordRecord = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  await database.words.put(updated);
  await markDataMutated(database);
  return updated;
}

/**
 * Add a user-verified custom relation between two words (e.g. personal collocation, idiom, or phrasal verb).
 */
export async function addCustomRelation(
  params: {
    sourceWord: string;
    targetWord: string;
    category: RelationCategory;
    relationType: RelationType;
    evidence: string;
  },
  database: WordExpansionDB = db,
): Promise<RelationRecord> {
  const sourceWordId = normalizeWordId(params.sourceWord);
  const targetWordId = normalizeWordId(params.targetWord);
  if (!sourceWordId || !targetWordId) {
    throw new Error('กรุณาระบุคำศัพท์ต้นทางและปลายทาง');
  }
  if (sourceWordId === targetWordId) {
    throw new Error('ไม่สามารถเชื่อมคำศัพท์เข้าหาตัวมันเองได้');
  }

  const now = new Date().toISOString();
  const rel: RelationRecord = {
    id: buildRelationId(sourceWordId, params.relationType, targetWordId),
    sourceWordId,
    targetWordId,
    category: params.category,
    relationType: params.relationType,
    evidence: params.evidence.trim() || 'User-documented relation',
    source: 'Personal Note (User)',
    reliability: 'user',
    createdAt: now,
  };

  await database.transaction('rw', [database.words, database.relations, database.userSettings], async () => {
    for (const wid of [sourceWordId, targetWordId]) {
      const exists = await database.words.get(wid);
      if (!exists) {
        await database.words.put({
          id: wid,
          word: wid,
          ipa: null,
          pronunciation: null,
          audioUrl: null,
          wordOrigin: null,
          root: null,
          prefixes: [],
          suffixes: [],
          cefrLevel: 'Unknown',
          usageNotes: null,
          sources: [{ name: 'Personal Note (User)', reliability: 'user', fetchedAt: now }],
          reliability: 'user',
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    await database.relations.put(rel);
    await markDataMutated(database);
  });

  return rel;
}
