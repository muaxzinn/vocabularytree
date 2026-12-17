import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Layers, Plus, RotateCw } from 'lucide-react';
import { db } from '../../db/database';
import {
  createFlashcardFromWord,
  reviewFlashcard,
  type ReviewGrade,
} from '../../services/learningService';

export function FlashcardsPage() {
  const [flipped, setFlipped] = useState(false);
  const [index, setIndex] = useState(0);

  const cards = useLiveQuery(
    () => db.flashcards.orderBy('dueAt').toArray(),
    [],
  );

  const words = useLiveQuery(() => db.words.limit(10).toArray(), []);

  const currentCard = cards && cards.length > 0 ? cards[index % cards.length] : null;

  const handleRate = async (grade: ReviewGrade) => {
    if (!currentCard) return;
    await reviewFlashcard(currentCard.id, grade);
    setFlipped(false);
    setIndex((i) => i + 1);
  };

  const handleGenerateStarterDeck = async () => {
    if (!words) return;
    for (const w of words.slice(0, 8)) {
      await createFlashcardFromWord(w.id);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Flashcards (SM-2)</h1>
            <p className="text-xs text-slate-500">
              ทบทวนคำศัพท์แบบ Spaced Repetition — บันทึกความก้าวหน้าลง IndexedDB อัตโนมัติ
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerateStarterDeck()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            สร้างการ์ดจากคลังคำศัพท์
          </button>
        </div>

        {!currentCard ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Layers className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              ยังไม่มี Flashcard ในสำรับ
            </p>
            <p className="mt-1 text-xs text-slate-500">
              กดปุ่ม &ldquo;สร้างการ์ดจากคลังคำศัพท์&rdquo; ด้านบน หรือกด &ldquo;+ Flashcard&rdquo; ใน Word Inspector
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                การ์ดทั้งหมด {cards?.length ?? 0} ใบ • ทบทวนแล้ว {currentCard.repetitions} ครั้ง
              </span>
              <span>Interval: {currentCard.intervalDays} วัน</span>
            </div>

            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="flex min-h-[260px] w-full flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm transition hover:border-indigo-300"
            >
              {!flipped ? (
                <>
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                    {currentCard.cefrLevel} {currentCard.partOfSpeech ? `• ${currentCard.partOfSpeech}` : ''}
                  </span>
                  <div className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                    {currentCard.front}
                  </div>
                  {currentCard.ipa && (
                    <div className="mt-2 font-mono text-sm text-indigo-600">
                      {currentCard.ipa}
                    </div>
                  )}
                  {currentCard.hint && (
                    <div className="mt-4 text-xs text-slate-400">
                      Hint: {currentCard.hint}
                    </div>
                  )}
                  <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                    <RotateCw className="h-3.5 w-3.5" />
                    คลิกเพื่อดูคำเฉลย
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    {currentCard.front}
                  </div>
                  <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-800 sm:text-lg">
                    {currentCard.back}
                  </p>
                </>
              )}
            </button>

            {flipped && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => void handleRate('again')}
                  className="min-h-[48px] rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  Again (1 วัน)
                </button>
                <button
                  type="button"
                  onClick={() => void handleRate('hard')}
                  className="min-h-[48px] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                >
                  Hard
                </button>
                <button
                  type="button"
                  onClick={() => void handleRate('good')}
                  className="min-h-[48px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  Good
                </button>
                <button
                  type="button"
                  onClick={() => void handleRate('easy')}
                  className="min-h-[48px] rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                >
                  Easy
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
