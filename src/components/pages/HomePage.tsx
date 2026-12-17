import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Download,
  GitFork,
  Layers,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { db } from '../../db/database';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  exportBackupAndDownload,
  getBackupStatus,
} from '../../services/backupService';
import type { CEFRLevel } from '../../types/vocabulary';

const CEFR_LEVELS: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const LEARNING_PATHS = [
  {
    id: 'path-value',
    title: 'Value & Evaluation Family',
    cefr: 'B1–C1',
    root: 'val (Latin: valēre)',
    seedWord: 'value',
    description: 'ขยายคำตระกูล value → valuable → invaluable → valuation → devalue → revalue',
  },
  {
    id: 'path-act',
    title: 'Action & Interaction Family',
    cefr: 'A2–B2',
    root: 'act / ag (Latin: agere)',
    seedWord: 'act',
    description: 'ฝึกแตกคำจากราก act → action, active, react, interact',
  },
  {
    id: 'path-create',
    title: 'Creation & Innovation Family',
    cefr: 'A2–B2',
    root: 'cre / creat (Latin: creāre)',
    seedWord: 'create',
    description: 'สร้างเครือข่ายคำศัพท์จาก create → creative, creation และ collocation',
  },
  {
    id: 'path-form',
    title: 'Form & Transformation Family',
    cefr: 'A2–B2',
    root: 'form (Latin: fōrma)',
    seedWord: 'form',
    description: 'เรียนรู้ prefix trans-, in- กับราก form → transform, inform',
  },
];

export function HomePage() {
  const { resetGraphToWord, setActiveTab } = useWorkspaceStore();

  const stats = useLiveQuery(async () => {
    const [words, relations, bookmarks, flashcards, progress, settings] =
      await Promise.all([
        db.words.toArray(),
        db.relations.count(),
        db.bookmarks.count(),
        db.flashcards.count(),
        db.learningProgress.toArray(),
        db.userSettings.get('default'),
      ]);

    const cefrCounts: Record<CEFRLevel, { total: number; mastered: number }> = {
      A1: { total: 0, mastered: 0 },
      A2: { total: 0, mastered: 0 },
      B1: { total: 0, mastered: 0 },
      B2: { total: 0, mastered: 0 },
      C1: { total: 0, mastered: 0 },
      C2: { total: 0, mastered: 0 },
      Unknown: { total: 0, mastered: 0 },
    };

    const progressMap = new Map(progress.map((p) => [p.wordId, p]));
    for (const w of words) {
      const bucket = cefrCounts[w.cefrLevel] ?? cefrCounts.Unknown;
      bucket.total += 1;
      if (progressMap.get(w.id)?.status === 'mastered') {
        bucket.mastered += 1;
      }
    }

    return {
      wordCount: words.length,
      relationCount: relations,
      bookmarkCount: bookmarks,
      flashcardCount: flashcards,
      masteredCount: progress.filter((p) => p.status === 'mastered').length,
      cefrCounts,
      settings,
    };
  }, []);

  const backupStatus = stats?.settings
    ? getBackupStatus(stats.settings)
    : null;

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Hero */}
        <div className="rounded-2xl border border-slate-200 bg-slate-900 p-6 text-white sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200">
            <Sparkles className="h-3.5 w-3.5" />
            108,094 คำ Offline Dictionary • Oxford 5000 + WordNet • Zero Server
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
            Word Expansion
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
            สตูดิโอขยายคลังคำศัพท์ภาษาอังกฤษส่วนตัวแบบ Knowledge Graph เก็บข้อมูลทั้งหมดใน IndexedDB บนเครื่องของคุณ พร้อมระบบ Backup/Restore ที่ตรวจสอบความถูกต้องได้จริง
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('explorer')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400"
            >
              เปิด Word Explorer
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quiz')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-700"
            >
              ทำแบบทดสอบคำศัพท์
            </button>
          </div>
        </div>

        {/* Honest Backup Alert */}
        {backupStatus?.needsBackup && (
          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <div className="text-sm font-semibold text-amber-900">
                  แนะนำให้สำรองข้อมูล (Local Backup Reminder)
                </div>
                <p className="text-xs text-amber-800">{backupStatus.reason}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void exportBackupAndDownload()}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Download className="h-3.5 w-3.5" />
              Backup Now
            </button>
          </div>
        )}

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <BookOpen className="h-4 w-4 text-indigo-600" />
              คำศัพท์ในเครื่อง
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {stats?.wordCount ?? 0}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <GitFork className="h-4 w-4 text-emerald-600" />
              ความสัมพันธ์
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {stats?.relationCount ?? 0}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Bookmark className="h-4 w-4 text-amber-600" />
              Bookmarks
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {stats?.bookmarkCount ?? 0}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Layers className="h-4 w-4 text-sky-600" />
              Flashcards
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {stats?.flashcardCount ?? 0}
            </div>
          </div>
        </div>

        {/* CEFR A1-C2 Progress */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">
            CEFR A1–C2 Vocabulary Distribution
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            จำนวนคำศัพท์ในฐานข้อมูลในเครื่องแยกตามระดับ CEFR และความก้าวหน้าการทบทวน
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CEFR_LEVELS.map((level) => {
              const info = stats?.cefrCounts[level] ?? { total: 0, mastered: 0 };
              const pct = info.total > 0 ? Math.round((info.mastered / info.total) * 100) : 0;
              return (
                <div
                  key={level}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">{level}</span>
                    <span className="text-xs font-medium text-slate-500">
                      {info.total} คำ
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-500">
                    Mastered: {info.mastered} ({pct}%)
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Learning Paths */}
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Learning Path — เส้นทางขยายคำจากรากศัพท์
            </h2>
            <p className="text-xs text-slate-500">
              คลิกเพื่อเปิดกราฟคำศัพท์และเริ่มขยายความรู้หลายระดับได้ทันที (ใช้งานได้แบบ Offline 100%)
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {LEARNING_PATHS.map((path) => (
              <button
                key={path.id}
                type="button"
                onClick={() => void resetGraphToWord(path.seedWord)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-400 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                      {path.title}
                    </span>
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      {path.cefr}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-slate-500">
                    {path.root}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {path.description}
                  </p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                  เปิดใน Knowledge Graph <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
