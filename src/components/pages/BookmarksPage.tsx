import { useLiveQuery } from 'dexie-react-hooks';
import { BookmarkX, ExternalLink } from 'lucide-react';
import { db, markDataMutated } from '../../db/database';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';

export function BookmarksPage() {
  const { searchAndAddWord } = useWorkspaceStore();

  const items = useLiveQuery(async () => {
    const bookmarks = await db.bookmarks.orderBy('createdAt').reverse().toArray();
    const enriched = await Promise.all(
      bookmarks.map(async (bm) => {
        const word = await db.words.get(bm.wordId);
        const sense = await db.senses.where('wordId').equals(bm.wordId).first();
        return { bm, word, sense };
      }),
    );
    return enriched;
  }, []);

  const handleRemove = async (id: string) => {
    await db.bookmarks.delete(id);
    await markDataMutated();
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bookmarks</h1>
          <p className="text-xs text-slate-500">
            คำศัพท์ที่คุณบันทึกไว้สำหรับทบทวนและขยายความสัมพันธ์ต่อ
          </p>
        </div>

        {!items || items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            ยังไม่มี Bookmark — กดปุ่ม Bookmark ใน Word Inspector เพื่อบันทึกคำที่สนใจ
          </div>
        ) : (
          <div className="space-y-3">
            {items.map(({ bm, word, sense }) => (
              <div
                key={bm.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-slate-900">
                      {word?.word ?? bm.wordId}
                    </span>
                    {word?.ipa && (
                      <span className="font-mono text-xs text-indigo-600">
                        {word.ipa}
                      </span>
                    )}
                  </div>
                  {sense?.thaiMeaning && (
                    <p className="mt-1 text-xs font-medium text-indigo-900">
                      {sense.thaiMeaning}
                    </p>
                  )}
                  {sense?.definition && (
                    <p className="mt-0.5 text-xs text-slate-600">{sense.definition}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void searchAndAddWord(bm.wordId)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-600 hover:text-white"
                  >
                    เปิดใน Graph
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove(bm.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Remove bookmark"
                  >
                    <BookmarkX className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
