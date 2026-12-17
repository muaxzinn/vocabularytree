export type RelationCategory =
  | 'morphological'
  | 'semantic'
  | 'lexical'
  | 'grammar';

export type MorphologicalRelationType =
  | 'root_word'
  | 'word_family'
  | 'prefix'
  | 'suffix'
  | 'derivation'
  | 'inflection'
  | 'compound_word';

export type SemanticRelationType =
  | 'synonym'
  | 'antonym'
  | 'related_word'
  | 'similar_meaning'
  | 'contextual_relation';

export type LexicalRelationType =
  | 'hypernym'
  | 'hyponym'
  | 'meronym'
  | 'holonym'
  | 'homonym'
  | 'homophone'
  | 'collocation'
  | 'idiom'
  | 'phrasal_verb';

export type GrammarRelationType =
  | 'noun_form'
  | 'verb_form'
  | 'adjective_form'
  | 'adverb_form'
  | 'singular_plural'
  | 'tense_form'
  | 'comparative_superlative';

export type RelationType =
  | MorphologicalRelationType
  | SemanticRelationType
  | LexicalRelationType
  | GrammarRelationType;

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'preposition'
  | 'conjunction'
  | 'interjection'
  | 'phrase'
  | 'idiom'
  | 'phrasal verb'
  | 'other';

export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'Unknown';

export type ReliabilityLevel = 'verified' | 'api' | 'user';

export type LearningStatus = 'new' | 'learning' | 'familiar' | 'mastered';

export interface WordSourceRef {
  name: string;
  url?: string;
  reliability: ReliabilityLevel;
  fetchedAt: string;
}

export interface WordRecord {
  id: string; // normalized lowercase word
  word: string;
  ipa: string | null;
  pronunciation: string | null;
  audioUrl: string | null;
  wordOrigin: string | null;
  root: string | null;
  prefixes: string[];
  suffixes: string[];
  cefrLevel: CEFRLevel;
  usageNotes: string | null;
  sources: WordSourceRef[];
  reliability: ReliabilityLevel;
  createdAt: string;
  updatedAt: string;
}

export interface SenseRecord {
  id: string;
  wordId: string;
  partOfSpeech: PartOfSpeech;
  definition: string;
  thaiMeaning: string | null;
  synonyms: string[];
  antonyms: string[];
  collocations: string[];
  wordForms: string[];
  source: string;
  order: number;
}

export interface RelationRecord {
  id: string; // deterministic: `${sourceWordId}::${relationType}::${targetWordId}`
  sourceWordId: string;
  targetWordId: string;
  category: RelationCategory;
  relationType: RelationType;
  label?: string;
  evidence: string;
  source: string;
  reliability: ReliabilityLevel;
  createdAt: string;
}

export interface RootRecord {
  id: string; // normalized root e.g. "val"
  root: string;
  origin: string;
  meaning: string;
  thaiMeaning: string | null;
  examples: string[];
  source: string;
}

export interface ExampleRecord {
  id: string;
  wordId: string;
  senseId: string | null;
  sentence: string;
  thaiTranslation: string | null;
  source: string;
}

export interface BookmarkRecord {
  id: string;
  wordId: string;
  note: string;
  tags: string[];
  createdAt: string;
}

export interface SearchHistoryRecord {
  id: string;
  query: string;
  wordId: string | null;
  searchedAt: string;
}

export interface LearningProgressRecord {
  wordId: string;
  status: LearningStatus;
  cefrLevel: CEFRLevel;
  reviewCount: number;
  correctCount: number;
  incorrectCount: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  easeFactor: number;
  intervalDays: number;
}

export interface FlashcardRecord {
  id: string;
  wordId: string;
  front: string;
  back: string;
  hint: string | null;
  ipa: string | null;
  partOfSpeech: string | null;
  cefrLevel: CEFRLevel;
  dueAt: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lastReviewedAt: string | null;
  createdAt: string;
}

export interface StoredGraphNode {
  id: string; // normalized wordId
  word: string;
  depth: number;
  parentId: string | null;
  position: { x: number; y: number };
  expanded: boolean;
  cefrLevel?: CEFRLevel;
  primaryPos?: string;
}

export interface StoredGraphEdge {
  id: string;
  source: string;
  target: string;
  category: RelationCategory;
  relationType: RelationType;
  sourceRef: string;
}

export interface GraphLayoutRecord {
  id: string; // default 'active-workspace'
  name: string;
  rootWordId: string | null;
  nodes: StoredGraphNode[];
  edges: StoredGraphEdge[];
  viewport: { x: number; y: number; zoom: number };
  collapsedNodeIds: string[];
  hiddenCategories: RelationCategory[];
  hiddenRelationTypes: RelationType[];
  focusWordId: string | null;
  maxNodesLimit: number;
  updatedAt: string;
}

export interface UserSettingsRecord {
  id: string; // 'default'
  lastBackupAt: string | null;
  lastDataMutationAt: string | null;
  backupReminderDays: number;
  defaultLayoutDirection: 'RIGHT' | 'DOWN';
  maxNodesPerExpansion: number;
  maxTotalNodes: number;
  updatedAt: string;
}

export type SidebarTab =
  | 'home'
  | 'explorer'
  | 'vocabulary'
  | 'bookmarks'
  | 'history'
  | 'flashcards'
  | 'quiz'
  | 'settings';

export type ExplorerViewMode = 'browse' | 'graph' | 'tree' | 'list';

export interface RelationCategoryMeta {
  id: RelationCategory;
  label: string;
  thaiLabel: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const RELATION_CATEGORY_META: Record<RelationCategory, RelationCategoryMeta> = {
  morphological: {
    id: 'morphological',
    label: 'Morphological',
    thaiLabel: 'โครงสร้างคำ / รากศัพท์',
    color: '#4f46e5',
    bgClass: 'bg-indigo-50',
    textClass: 'text-indigo-700',
    borderClass: 'border-indigo-200',
  },
  semantic: {
    id: 'semantic',
    label: 'Semantic',
    thaiLabel: 'ความหมาย',
    color: '#059669',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200',
  },
  lexical: {
    id: 'lexical',
    label: 'Lexical',
    thaiLabel: 'กลุ่มคำ / คำศัพท์สัมพันธ์',
    color: '#d97706',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-200',
  },
  grammar: {
    id: 'grammar',
    label: 'Grammar',
    thaiLabel: 'ไวยากรณ์ / รูปคำ',
    color: '#0284c7',
    bgClass: 'bg-sky-50',
    textClass: 'text-sky-700',
    borderClass: 'border-sky-200',
  },
};

export const RELATION_TYPE_LABELS: Record<RelationType, string> = {
  root_word: 'Root Word',
  word_family: 'Word Family',
  prefix: 'Prefix',
  suffix: 'Suffix',
  derivation: 'Derivation',
  inflection: 'Inflection',
  compound_word: 'Compound Word',
  synonym: 'Synonym',
  antonym: 'Antonym',
  related_word: 'Related Word',
  similar_meaning: 'Similar Meaning',
  contextual_relation: 'Contextual',
  hypernym: 'Hypernym',
  hyponym: 'Hyponym',
  meronym: 'Meronym',
  holonym: 'Holonym',
  homonym: 'Homonym',
  homophone: 'Homophone',
  collocation: 'Collocation',
  idiom: 'Idiom',
  phrasal_verb: 'Phrasal Verb',
  noun_form: 'Noun',
  verb_form: 'Verb',
  adjective_form: 'Adjective',
  adverb_form: 'Adverb',
  singular_plural: 'Singular / Plural',
  tense_form: 'Tense Form',
  comparative_superlative: 'Comparative / Superlative',
};
