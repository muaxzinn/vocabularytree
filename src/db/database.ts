import Dexie, { type EntityTable } from 'dexie';
import type {
  WordRecord,
  SenseRecord,
  RelationRecord,
  RootRecord,
  ExampleRecord,
  BookmarkRecord,
  SearchHistoryRecord,
  LearningProgressRecord,
  FlashcardRecord,
  GraphLayoutRecord,
  UserSettingsRecord,
} from '../types/vocabulary';

export const DEFAULT_SETTINGS_ID = 'default';
export const DEFAULT_GRAPH_LAYOUT_ID = 'active-workspace';

export class WordExpansionDB extends Dexie {
  words!: EntityTable<WordRecord, 'id'>;
  senses!: EntityTable<SenseRecord, 'id'>;
  relations!: EntityTable<RelationRecord, 'id'>;
  roots!: EntityTable<RootRecord, 'id'>;
  examples!: EntityTable<ExampleRecord, 'id'>;
  bookmarks!: EntityTable<BookmarkRecord, 'id'>;
  searchHistory!: EntityTable<SearchHistoryRecord, 'id'>;
  learningProgress!: EntityTable<LearningProgressRecord, 'wordId'>;
  flashcards!: EntityTable<FlashcardRecord, 'id'>;
  graphLayouts!: EntityTable<GraphLayoutRecord, 'id'>;
  userSettings!: EntityTable<UserSettingsRecord, 'id'>;

  constructor(dbName = 'WordExpansionDB') {
    super(dbName);

    // Version 1: Initial local-first schema. Future schema upgrades add version(2).stores(...).upgrade(...)
    // without dropping user data.
    this.version(1).stores({
      words: 'id, word, root, cefrLevel, reliability, updatedAt',
      senses: 'id, wordId, partOfSpeech, order',
      relations:
        'id, sourceWordId, targetWordId, category, relationType, [sourceWordId+category], [sourceWordId+targetWordId]',
      roots: 'id, root, origin',
      examples: 'id, wordId, senseId',
      bookmarks: 'id, &wordId, createdAt',
      searchHistory: 'id, query, wordId, searchedAt',
      learningProgress: 'wordId, status, cefrLevel, nextReviewAt',
      flashcards: 'id, wordId, cefrLevel, dueAt',
      graphLayouts: 'id, rootWordId, updatedAt',
      userSettings: 'id, updatedAt',
    });
  }
}

export const db = new WordExpansionDB();

export function normalizeWordId(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function buildRelationId(
  sourceWordId: string,
  relationType: string,
  targetWordId: string,
): string {
  return `${normalizeWordId(sourceWordId)}::${relationType}::${normalizeWordId(targetWordId)}`;
}

export async function ensureUserSettings(
  database: WordExpansionDB = db,
): Promise<UserSettingsRecord> {
  const existing = await database.userSettings.get(DEFAULT_SETTINGS_ID);
  if (existing) return existing;

  const now = new Date().toISOString();
  const initial: UserSettingsRecord = {
    id: DEFAULT_SETTINGS_ID,
    lastBackupAt: null,
    lastDataMutationAt: null,
    backupReminderDays: 7,
    defaultLayoutDirection: 'RIGHT',
    maxNodesPerExpansion: 12,
    maxTotalNodes: 60,
    updatedAt: now,
  };
  await database.userSettings.put(initial);
  return initial;
}

export async function markDataMutated(
  database: WordExpansionDB = db,
): Promise<void> {
  const settings = await ensureUserSettings(database);
  const now = new Date().toISOString();
  await database.userSettings.put({
    ...settings,
    lastDataMutationAt: now,
    updatedAt: now,
  });
}

export async function getAllTableCounts(database: WordExpansionDB = db) {
  const [
    words,
    senses,
    relations,
    roots,
    examples,
    bookmarks,
    searchHistory,
    learningProgress,
    flashcards,
    graphLayouts,
    userSettings,
  ] = await Promise.all([
    database.words.count(),
    database.senses.count(),
    database.relations.count(),
    database.roots.count(),
    database.examples.count(),
    database.bookmarks.count(),
    database.searchHistory.count(),
    database.learningProgress.count(),
    database.flashcards.count(),
    database.graphLayouts.count(),
    database.userSettings.count(),
  ]);

  return {
    words,
    senses,
    relations,
    roots,
    examples,
    bookmarks,
    searchHistory,
    learningProgress,
    flashcards,
    graphLayouts,
    userSettings,
  };
}

export async function deleteWordCascade(
  wordId: string,
  database: WordExpansionDB = db,
): Promise<void> {
  const normalized = normalizeWordId(wordId);
  await database.transaction(
    'rw',
    [
      database.words,
      database.senses,
      database.relations,
      database.examples,
      database.bookmarks,
      database.learningProgress,
      database.flashcards,
      database.userSettings,
    ],
    async () => {
      await database.words.delete(normalized);
      await database.senses.where('wordId').equals(normalized).delete();
      await database.relations.where('sourceWordId').equals(normalized).delete();
      await database.relations.where('targetWordId').equals(normalized).delete();
      await database.examples.where('wordId').equals(normalized).delete();
      await database.bookmarks.where('wordId').equals(normalized).delete();
      await database.learningProgress.delete(normalized);
      await database.flashcards.where('wordId').equals(normalized).delete();
      await markDataMutated(database);
    },
  );
}
