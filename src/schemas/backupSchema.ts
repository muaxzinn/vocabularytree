import { z } from 'zod';

export const CURRENT_BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APP_NAME = 'WordExpansion';

const RelationCategorySchema = z.enum([
  'morphological',
  'semantic',
  'lexical',
  'grammar',
]);

const RelationTypeSchema = z.enum([
  'root_word',
  'word_family',
  'prefix',
  'suffix',
  'derivation',
  'inflection',
  'compound_word',
  'synonym',
  'antonym',
  'related_word',
  'similar_meaning',
  'contextual_relation',
  'hypernym',
  'hyponym',
  'meronym',
  'holonym',
  'homonym',
  'homophone',
  'collocation',
  'idiom',
  'phrasal_verb',
  'noun_form',
  'verb_form',
  'adjective_form',
  'adverb_form',
  'singular_plural',
  'tense_form',
  'comparative_superlative',
]);

const PartOfSpeechSchema = z.enum([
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
  'other',
]);

const CEFRLevelSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Unknown']);
const ReliabilityLevelSchema = z.enum(['verified', 'api', 'user']);
const LearningStatusSchema = z.enum(['new', 'learning', 'familiar', 'mastered']);

export const WordSourceRefSchema = z.object({
  name: z.string().min(1),
  url: z.string().optional(),
  reliability: ReliabilityLevelSchema,
  fetchedAt: z.string(),
});

export const WordRecordSchema = z.object({
  id: z.string().min(1),
  word: z.string().min(1),
  ipa: z.string().nullable(),
  pronunciation: z.string().nullable(),
  audioUrl: z.string().nullable(),
  wordOrigin: z.string().nullable(),
  root: z.string().nullable(),
  prefixes: z.array(z.string()),
  suffixes: z.array(z.string()),
  cefrLevel: CEFRLevelSchema,
  usageNotes: z.string().nullable(),
  sources: z.array(WordSourceRefSchema),
  reliability: ReliabilityLevelSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SenseRecordSchema = z.object({
  id: z.string().min(1),
  wordId: z.string().min(1),
  partOfSpeech: PartOfSpeechSchema,
  definition: z.string().min(1),
  thaiMeaning: z.string().nullable(),
  synonyms: z.array(z.string()),
  antonyms: z.array(z.string()),
  collocations: z.array(z.string()),
  wordForms: z.array(z.string()),
  source: z.string(),
  order: z.number(),
});

export const RelationRecordSchema = z.object({
  id: z.string().min(1),
  sourceWordId: z.string().min(1),
  targetWordId: z.string().min(1),
  category: RelationCategorySchema,
  relationType: RelationTypeSchema,
  label: z.string().optional(),
  evidence: z.string(),
  source: z.string(),
  reliability: ReliabilityLevelSchema,
  createdAt: z.string(),
});

export const RootRecordSchema = z.object({
  id: z.string().min(1),
  root: z.string().min(1),
  origin: z.string(),
  meaning: z.string(),
  thaiMeaning: z.string().nullable(),
  examples: z.array(z.string()),
  source: z.string(),
});

export const ExampleRecordSchema = z.object({
  id: z.string().min(1),
  wordId: z.string().min(1),
  senseId: z.string().nullable(),
  sentence: z.string().min(1),
  thaiTranslation: z.string().nullable(),
  source: z.string(),
});

export const BookmarkRecordSchema = z.object({
  id: z.string().min(1),
  wordId: z.string().min(1),
  note: z.string(),
  tags: z.array(z.string()),
  createdAt: z.string(),
});

export const SearchHistoryRecordSchema = z.object({
  id: z.string().min(1),
  query: z.string().min(1),
  wordId: z.string().nullable(),
  searchedAt: z.string(),
});

export const LearningProgressRecordSchema = z.object({
  wordId: z.string().min(1),
  status: LearningStatusSchema,
  cefrLevel: CEFRLevelSchema,
  reviewCount: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  incorrectCount: z.number().int().nonnegative(),
  lastReviewedAt: z.string().nullable(),
  nextReviewAt: z.string().nullable(),
  easeFactor: z.number().positive(),
  intervalDays: z.number().nonnegative(),
});

export const FlashcardRecordSchema = z.object({
  id: z.string().min(1),
  wordId: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
  hint: z.string().nullable(),
  ipa: z.string().nullable(),
  partOfSpeech: z.string().nullable(),
  cefrLevel: CEFRLevelSchema,
  dueAt: z.string(),
  intervalDays: z.number().nonnegative(),
  easeFactor: z.number().positive(),
  repetitions: z.number().int().nonnegative(),
  lastReviewedAt: z.string().nullable(),
  createdAt: z.string(),
});

const StoredGraphNodeSchema = z.object({
  id: z.string().min(1),
  word: z.string().min(1),
  depth: z.number().int().nonnegative(),
  parentId: z.string().nullable(),
  position: z.object({ x: z.number(), y: z.number() }),
  expanded: z.boolean(),
  cefrLevel: CEFRLevelSchema.optional(),
  primaryPos: z.string().optional(),
});

const StoredGraphEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  category: RelationCategorySchema,
  relationType: RelationTypeSchema,
  sourceRef: z.string(),
});

export const GraphLayoutRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  rootWordId: z.string().nullable(),
  nodes: z.array(StoredGraphNodeSchema),
  edges: z.array(StoredGraphEdgeSchema),
  viewport: z.object({ x: z.number(), y: z.number(), zoom: z.number() }),
  collapsedNodeIds: z.array(z.string()),
  hiddenCategories: z.array(RelationCategorySchema),
  hiddenRelationTypes: z.array(RelationTypeSchema),
  focusWordId: z.string().nullable(),
  maxNodesLimit: z.number().int().positive(),
  updatedAt: z.string(),
});

export const UserSettingsRecordSchema = z.object({
  id: z.string().min(1),
  lastBackupAt: z.string().nullable(),
  lastDataMutationAt: z.string().nullable(),
  backupReminderDays: z.number().int().positive(),
  defaultLayoutDirection: z.enum(['RIGHT', 'DOWN']),
  maxNodesPerExpansion: z.number().int().positive(),
  maxTotalNodes: z.number().int().positive(),
  updatedAt: z.string(),
});

export const BackupDataSchema = z.object({
  words: z.array(WordRecordSchema),
  senses: z.array(SenseRecordSchema),
  relations: z.array(RelationRecordSchema),
  roots: z.array(RootRecordSchema),
  examples: z.array(ExampleRecordSchema),
  bookmarks: z.array(BookmarkRecordSchema),
  searchHistory: z.array(SearchHistoryRecordSchema),
  learningProgress: z.array(LearningProgressRecordSchema),
  flashcards: z.array(FlashcardRecordSchema),
  graphLayouts: z.array(GraphLayoutRecordSchema),
  userSettings: z.array(UserSettingsRecordSchema),
});

export const BackupCountsSchema = z.object({
  words: z.number().int().nonnegative(),
  senses: z.number().int().nonnegative(),
  relations: z.number().int().nonnegative(),
  roots: z.number().int().nonnegative(),
  examples: z.number().int().nonnegative(),
  bookmarks: z.number().int().nonnegative(),
  searchHistory: z.number().int().nonnegative(),
  learningProgress: z.number().int().nonnegative(),
  flashcards: z.number().int().nonnegative(),
  graphLayouts: z.number().int().nonnegative(),
  userSettings: z.number().int().nonnegative(),
});

export const BackupFileSchema = z.object({
  appName: z.literal(BACKUP_APP_NAME),
  schemaVersion: z.number().int().min(1).max(CURRENT_BACKUP_SCHEMA_VERSION),
  exportedAt: z.string().min(1),
  checksum: z.string().min(1),
  counts: BackupCountsSchema,
  data: BackupDataSchema,
});

export type BackupFile = z.infer<typeof BackupFileSchema>;
export type BackupCounts = z.infer<typeof BackupCountsSchema>;
export type BackupData = z.infer<typeof BackupDataSchema>;
