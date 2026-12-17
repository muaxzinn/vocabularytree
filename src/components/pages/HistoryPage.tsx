import { useLiveQuery } from 'dexie-react-hooks';
import { Clock, ExternalLink, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';

export function HistoryPage() {
  const { searchAndAddWord } = useWorkspaceStore();

  const history = useLiveQuery(
    () => db.searchHistory.orderBy('searchedAt').reverse().limit(100).toArray(),
    [],
  );

  const handleClear = async () => {
    await db.searchHistory.clear();
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Search History</h1>
            <p className="text-xs text-slate-500">
              ประวัติการค้นหาคำศัพท์ทั้งหมดในเครื่องของคุณ
            </p>
          </div>
          {history && history.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClear()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              ล้างประวัติ
            </button>
          )}
        </div>

        {!history || history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            ยังไม่มีประวัติการค้นหา
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {item.query}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {new Date(item.searchedAt).toLocaleString('th-TH')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void searchAndAddWord(item.wordId ?? item.query)}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-indigo-600 hover:text-white"
                >
                  เปิดดู
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
