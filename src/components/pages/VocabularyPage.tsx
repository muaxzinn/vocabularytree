import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExternalLink, Search, Trash2 } from 'lucide-react';
import { db, deleteWordCascade } from '../../db/database';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { CEFRLevel } from '../../types/vocabulary';

const CEFR_FILTERS: Array<CEFRLevel | 'ALL'> = [
  'ALL',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
  'Unknown',
];

export function VocabularyPage() {
  const { searchAndAddWord } = useWorkspaceStore();
  const [filterText, setFilterText] = useState('');
  const [cefrFilter, setCefrFilter] = useState<CEFRLevel | 'ALL'>('ALL');
  const [visibleCount, setVisibleCount] = useState(60);

  const data = useLiveQuery(async () => {
    const [words, senses, progress] = await Promise.all([
      db.words.orderBy('word').toArray(),
      db.senses.toArray(),
      db.learningProgress.toArray(),
    ]);
    const senseMap = new Map<string, (typeof senses)[number]>();
    for (const s of senses) {
      if (!senseMap.has(s.wordId)) senseMap.set(s.wordId, s);
    }
    const progressMap = new Map(progress.map((p) => [p.wordId, p]));
    return words.map((w) => ({
      word: w,
      sense: senseMap.get(w.id),
      progress: progressMap.get(w.id),
    }));
  }, []);

  const filtered = (data ?? []).filter((item) => {
    if (cefrFilter !== 'ALL' && item.word.cefrLevel !== cefrFilter) return false;
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return (
      item.word.word.toLowerCase().includes(q) ||
      (item.sense?.thaiMeaning ?? '').toLowerCase().includes(q) ||
      (item.sense?.definition ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">My Vocabulary</h1>
            <p className="text-xs text-slate-500">
              คลังคำศัพท์ทั้งหมดที่บันทึกไว้ใน IndexedDB ({filtered.length} คำ)
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="กรองคำศัพท์หรือความหมาย..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CEFR_FILTERS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setCefrFilter(lvl)}
              className={[
                'min-h-[34px] rounded-full border px-3 text-xs font-semibold transition',
                cefrFilter === lvl
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              ].join(' ')}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.slice(0, visibleCount).map(({ word, sense, progress }) => (
            <div
              key={word.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-slate-900">{word.word}</div>
                    {word.ipa && (
                      <div className="font-mono text-xs text-indigo-600">{word.ipa}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {word.cefrLevel}
                    </span>
                    {progress && (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {progress.status}
                      </span>
                    )}
                  </div>
                </div>
                {sense ? (
                  <div className="mt-2 space-y-1">
                    {sense.thaiMeaning && (
                      <p className="text-xs font-medium text-indigo-900">
                        {sense.thaiMeaning}
                      </p>
                    )}
                    <p className="line-clamp-2 text-xs text-slate-600">
                      {sense.definition}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs italic text-slate-400">
                    ยังไม่มีคำนิยาม (กดเปิดใน Graph เพื่อดึงออนไลน์)
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => void searchAndAddWord(word.id)}
                  className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  เปิดใน Explorer
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteWordCascade(word.id)}
                  aria-label={`Delete ${word.word}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {filtered.length > visibleCount && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 60)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              แสดงเพิ่มอีก 60 คำ (แสดงแล้ว {visibleCount.toLocaleString()} / {filtered.length.toLocaleString()})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
