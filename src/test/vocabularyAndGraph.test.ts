import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WordExpansionDB } from '../db/database';
import { seedInitialDatabaseIfEmpty } from '../data/curatedSeed';
import {
  addCustomRelation,
  getExpansionRelations,
  lookupAndCacheWord,
  recordSearchHistory,
} from '../services/vocabularyEngine';
import {
  createFlashcardFromWord,
  generateQuizQuestions,
  reviewFlashcard,
  toggleBookmark,
} from '../services/learningService';
import {
  getHiddenByCollapseSet,
  isCyclicTarget,
} from '../store/useWorkspaceStore';
import type { StoredGraphNode } from '../types/vocabulary';

describe('Vocabulary Engine, Graph Safety & Learning Features', () => {
  let testDb: WordExpansionDB;

  beforeEach(async () => {
    testDb = new WordExpansionDB(`VocabTestDB-${Date.now()}-${Math.random()}`);
    await seedInitialDatabaseIfEmpty(testDb);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testDb.delete();
  });

  it('expands curated VALUE word family offline across multiple levels', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const level1 = await getExpansionRelations('value', {
      allowOnlineFetch: false,
      database: testDb,
    });
    const level1Targets = level1.map((r) => r.targetWordId);
    expect(level1Targets).toContain('valuable');
    expect(level1Targets).toContain('valuation');
    expect(level1Targets).toContain('devalue');
    expect(level1Targets).toContain('revalue');

    const level2 = await getExpansionRelations('valuable', {
      allowOnlineFetch: false,
      database: testDb,
    });
    const level2Targets = level2.map((r) => r.targetWordId);
    expect(level2Targets).toContain('valuably');
    expect(level2Targets).toContain('invaluable');

    // Zero external network calls for offline curated lookup
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('prevents cyclic expansion and hides descendants when a branch is collapsed', () => {
    const nodes: StoredGraphNode[] = [
      { id: 'value', word: 'value', depth: 0, parentId: null, position: { x: 0, y: 0 }, expanded: true },
      { id: 'valuable', word: 'valuable', depth: 1, parentId: 'value', position: { x: 200, y: 0 }, expanded: true },
      { id: 'valuably', word: 'valuably', depth: 2, parentId: 'valuable', position: { x: 400, y: 0 }, expanded: false },
      { id: 'valuation', word: 'valuation', depth: 1, parentId: 'value', position: { x: 200, y: 100 }, expanded: false },
    ];

    // Expanding valuably -> value (its grandparent) must be blocked as cyclic
    expect(isCyclicTarget(nodes, 'valuably', 'value')).toBe(true);
    expect(isCyclicTarget(nodes, 'valuably', 'valuable')).toBe(true);
    expect(isCyclicTarget(nodes, 'valuably', 'valuably')).toBe(true);
    expect(isCyclicTarget(nodes, 'valuably', 'invaluable')).toBe(false);

    // Collapsing "valuable" hides "valuably" but keeps "valuation"
    const hidden = getHiddenByCollapseSet(nodes, ['valuable']);
    expect(hidden.has('valuably')).toBe(true);
    expect(hidden.has('valuation')).toBe(false);
    expect(hidden.has('valuable')).toBe(false);
  });

  it('persists bookmarks, search history, custom relations, flashcards SM-2, and quiz questions in IndexedDB', async () => {
    // Bookmark
    const added = await toggleBookmark('value', 'test note', testDb);
    expect(added).toBe(true);
    expect(await testDb.bookmarks.count()).toBe(1);

    // Search history
    await recordSearchHistory('value', 'value', testDb);
    expect(await testDb.searchHistory.count()).toBe(1);

    // Custom relation
    const rel = await addCustomRelation(
      {
        sourceWord: 'value',
        targetWord: 'priceless',
        category: 'semantic',
        relationType: 'similar_meaning',
        evidence: 'Personal study note',
      },
      testDb,
    );
    expect(rel.sourceWordId).toBe('value');
    expect(await testDb.words.get('priceless')).toBeDefined();

    // Flashcard + SM-2 review
    const card = await createFlashcardFromWord('value', testDb);
    expect(card).not.toBeNull();
    const reviewed = await reviewFlashcard(card!.id, 'good', testDb);
    expect(reviewed?.repetitions).toBe(1);
    expect(reviewed?.intervalDays).toBe(1);

    // Learning progress updated
    const prog = await testDb.learningProgress.get('value');
    expect(prog?.reviewCount).toBe(1);
    expect(prog?.correctCount).toBe(1);

    // Quizzes across all 3 modes
    const meaningQuiz = await generateQuizQuestions('meaning', 4, testDb);
    const formationQuiz = await generateQuizQuestions('formation', 4, testDb);
    const semQuiz = await generateQuizQuestions('synonym_antonym', 4, testDb);
    expect(meaningQuiz.length).toBeGreaterThan(0);
    expect(formationQuiz.length).toBeGreaterThan(0);
    expect(semQuiz.length).toBeGreaterThan(0);
  });

  it('returns cached local data without calling network when offline', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

    const bundle = await lookupAndCacheWord('value', { database: testDb });
    expect(bundle?.word.id).toBe('value');
    expect(bundle?.fetchedOnline).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  });
});
