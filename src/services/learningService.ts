import { db, markDataMutated, normalizeWordId, type WordExpansionDB } from '../db/database';
import type {
  FlashcardRecord,
  LearningProgressRecord,
  LearningStatus,
} from '../types/vocabulary';

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export interface QuizQuestion {
  id: string;
  mode: 'meaning' | 'formation' | 'synonym_antonym';
  wordId: string;
  prompt: string;
  hint?: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export async function toggleBookmark(
  wordId: string,
  note = '',
  database: WordExpansionDB = db,
): Promise<boolean> {
  const id = normalizeWordId(wordId);
  const existing = await database.bookmarks.where('wordId').equals(id).first();
  if (existing) {
    await database.bookmarks.delete(existing.id);
    await markDataMutated(database);
    return false;
  }

  await database.bookmarks.put({
    id: `bm-${id}`,
    wordId: id,
    note,
    tags: [],
    createdAt: new Date().toISOString(),
  });
  await markDataMutated(database);
  return true;
}

export async function createFlashcardFromWord(
  wordId: string,
  database: WordExpansionDB = db,
): Promise<FlashcardRecord | null> {
  const id = normalizeWordId(wordId);
  const existing = await database.flashcards.where('wordId').equals(id).first();
  if (existing) return existing;

  const word = await database.words.get(id);
  if (!word) return null;

  const senses = await database.senses.where('wordId').equals(id).sortBy('order');
  const firstSense = senses[0];
  const backParts: string[] = [];
  if (firstSense?.thaiMeaning) backParts.push(firstSense.thaiMeaning);
  if (firstSense?.definition) backParts.push(firstSense.definition);
  if (backParts.length === 0) {
    backParts.push('ยังไม่มีคำนิยามในฐานข้อมูล (สามารถเพิ่มใน Word Inspector ได้)');
  }

  const now = new Date().toISOString();
  const card: FlashcardRecord = {
    id: `fc-${id}`,
    wordId: id,
    front: word.word,
    back: backParts.join(' — '),
    hint: word.root ? `Root: ${word.root}` : word.wordOrigin ?? null,
    ipa: word.ipa,
    partOfSpeech: firstSense?.partOfSpeech ?? null,
    cefrLevel: word.cefrLevel,
    dueAt: now,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lastReviewedAt: null,
    createdAt: now,
  };

  await database.flashcards.put(card);
  await markDataMutated(database);
  return card;
}

/**
 * SM-2 Spaced Repetition rating update for Flashcards + synced LearningProgress.
 */
export async function reviewFlashcard(
  cardId: string,
  grade: ReviewGrade,
  database: WordExpansionDB = db,
): Promise<FlashcardRecord | null> {
  const card = await database.flashcards.get(cardId);
  if (!card) return null;

  const qualityMap: Record<ReviewGrade, number> = {
    again: 1,
    hard: 3,
    good: 4,
    easy: 5,
  };
  const q = qualityMap[grade];

  let repetitions = card.repetitions;
  let intervalDays = card.intervalDays;
  let easeFactor = card.easeFactor;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)),
  );

  const now = new Date();
  const nextDue = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);

  const updatedCard: FlashcardRecord = {
    ...card,
    repetitions,
    intervalDays,
    easeFactor,
    lastReviewedAt: now.toISOString(),
    dueAt: nextDue.toISOString(),
  };

  await database.flashcards.put(updatedCard);
  await recordLearningAttempt(card.wordId, q >= 3, database);
  return updatedCard;
}

export async function recordLearningAttempt(
  wordId: string,
  isCorrect: boolean,
  database: WordExpansionDB = db,
): Promise<LearningProgressRecord> {
  const id = normalizeWordId(wordId);
  const existing = await database.learningProgress.get(id);
  const word = await database.words.get(id);

  const reviewCount = (existing?.reviewCount ?? 0) + 1;
  const correctCount = (existing?.correctCount ?? 0) + (isCorrect ? 1 : 0);
  const incorrectCount = (existing?.incorrectCount ?? 0) + (isCorrect ? 0 : 1);
  const accuracy = correctCount / reviewCount;

  let status: LearningStatus = 'learning';
  if (correctCount >= 4 && accuracy >= 0.8) status = 'mastered';
  else if (correctCount >= 2 && accuracy >= 0.6) status = 'familiar';

  const now = new Date().toISOString();
  const record: LearningProgressRecord = {
    wordId: id,
    status,
    cefrLevel: word?.cefrLevel ?? existing?.cefrLevel ?? 'Unknown',
    reviewCount,
    correctCount,
    incorrectCount,
    lastReviewedAt: now,
    nextReviewAt: new Date(Date.now() + (isCorrect ? 3 : 1) * 86400000).toISOString(),
    easeFactor: existing?.easeFactor ?? 2.5,
    intervalDays: isCorrect ? Math.max(1, (existing?.intervalDays ?? 1) * 2) : 1,
  };

  await database.learningProgress.put(record);
  await markDataMutated(database);
  return record;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function generateQuizQuestions(
  mode: QuizQuestion['mode'],
  count = 6,
  database: WordExpansionDB = db,
): Promise<QuizQuestion[]> {
  const [words, senses, relations] = await Promise.all([
    database.words.toArray(),
    database.senses.toArray(),
    database.relations.toArray(),
  ]);

  const questions: QuizQuestion[] = [];

  if (mode === 'meaning') {
    const sensesByWord = new Map<string, (typeof senses)[number]>();
    for (const s of senses) {
      if (!sensesByWord.has(s.wordId)) sensesByWord.set(s.wordId, s);
    }
    const candidates = shuffle(
      words.filter((w) => sensesByWord.has(w.id)),
    ).slice(0, count);

    const allMeanings = Array.from(sensesByWord.values()).map(
      (s) => s.thaiMeaning || s.definition,
    );

    for (const w of candidates) {
      const sense = sensesByWord.get(w.id)!;
      const correct = sense.thaiMeaning || sense.definition;
      const distractors = shuffle(allMeanings.filter((m) => m !== correct)).slice(0, 3);
      if (distractors.length < 2) continue;

      questions.push({
        id: `q-mean-${w.id}`,
        mode,
        wordId: w.id,
        prompt: `ความหมายของคำว่า "${w.word}" (${sense.partOfSpeech}) คือข้อใด?`,
        hint: w.ipa ?? undefined,
        options: shuffle([correct, ...distractors]),
        correctAnswer: correct,
        explanation: `${w.word}: ${sense.definition}${sense.thaiMeaning ? ` (${sense.thaiMeaning})` : ''}`,
      });
    }
  } else if (mode === 'formation') {
    const morphRels = shuffle(
      relations.filter((r) => r.category === 'morphological'),
    );
    const allWordNames = words.map((w) => w.word);

    for (const rel of morphRels.slice(0, count)) {
      const distractors = shuffle(
        allWordNames.filter((w) => w !== rel.targetWordId && w !== rel.sourceWordId),
      ).slice(0, 3);
      if (distractors.length < 2) continue;

      questions.push({
        id: `q-form-${rel.id}`,
        mode,
        wordId: rel.targetWordId,
        prompt: `คำใดเกิดจากการแตกคำแบบ "${rel.relationType.replace('_', ' ')}" จากคำว่า "${rel.sourceWordId}"?`,
        hint: rel.evidence,
        options: shuffle([rel.targetWordId, ...distractors]),
        correctAnswer: rel.targetWordId,
        explanation: `${rel.sourceWordId} → ${rel.targetWordId}: ${rel.evidence}`,
      });
    }
  } else {
    const semRels = shuffle(
      relations.filter(
        (r) => r.relationType === 'synonym' || r.relationType === 'antonym',
      ),
    );
    const allWordNames = words.map((w) => w.word);

    for (const rel of semRels.slice(0, count)) {
      const distractors = shuffle(
        allWordNames.filter((w) => w !== rel.targetWordId && w !== rel.sourceWordId),
      ).slice(0, 3);
      if (distractors.length < 2) continue;

      const label = rel.relationType === 'synonym' ? 'คำเหมือน (Synonym)' : 'คำตรงข้าม (Antonym)';
      questions.push({
        id: `q-sem-${rel.id}`,
        mode,
        wordId: rel.sourceWordId,
        prompt: `ข้อใดคือ ${label} ของคำว่า "${rel.sourceWordId}"?`,
        options: shuffle([rel.targetWordId, ...distractors]),
        correctAnswer: rel.targetWordId,
        explanation: `${rel.sourceWordId} ↔ ${rel.targetWordId} (${rel.relationType}) — ${rel.evidence}`,
      });
    }
  }

  return questions;
}
