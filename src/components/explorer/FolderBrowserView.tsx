import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  GitFork,
  GraduationCap,
  Library,
  Network,
  Search,
} from 'lucide-react';
import { db } from '../../db/database';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  RELATION_CATEGORY_META,
  RELATION_TYPE_LABELS,
  type CEFRLevel,
  type WordRecord,
} from '../../types/vocabulary';

type Crumb =
  | { kind: 'cefr-root'; label: string }
  | { kind: 'cefr-level'; level: CEFRLevel; label: string }
  | { kind: 'cefr-letter'; level: CEFRLevel; letter: string; label: string }
  | { kind: 'az-root'; label: string }
  | { kind: 'az-letter'; letter: string; label: string }
  | { kind: 'families-root'; label: string }
  | { kind: 'word-folder'; wordId: string; label: string }
  | { kind: 'bookmarks-root'; label: string };

const CEFR_META: Array<{ level: CEFRLevel; title: string; subtitle: string }> = [
  { level: 'A1', title: 'A1 — Beginner', subtitle: 'คำศัพท์พื้นฐานเริ่มต้นที่ใช้บ่อยที่สุด' },
  { level: 'A2', title: 'A2 — Elementary', subtitle: 'คำศัพท์ชีวิตประจำวันและการสื่อสารเบื้องต้น' },
  { level: 'B1', title: 'B1 — Intermediate', subtitle: 'คำศัพท์ระดับกลางสำหรับอ่านบทความและทำงาน' },
  { level: 'B2', title: 'B2 — Upper-Intermediate', subtitle: 'คำศัพท์ระดับสูงขึ้นสำหรับวิชาการและธุรกิจ' },
  { level: 'C1', title: 'C1 — Advanced', subtitle: 'คำศัพท์ขั้นสูง เฉพาะทาง และละเอียดอ่อน' },
];

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function FolderBrowserView() {
  const {
    selectedWordId,
    selectWord,
    resetGraphToWord,
    setExplorerView,
  } = useWorkspaceStore();

  const [path, setPath] = useState<Crumb[]>([]);
  const [filter, setFilter] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);

  const current = path[path.length - 1] ?? null;

  const pushCrumb = (crumb: Crumb) => {
    setPath((prev) => [...prev, crumb]);
    setFilter('');
    setVisibleLimit(60);
  };

  const jumpToCrumb = (index: number) => {
    if (index < 0) {
      setPath([]);
    } else {
      setPath((prev) => prev.slice(0, index + 1));
    }
    setFilter('');
    setVisibleLimit(60);
  };

  const goBack = () => {
    setPath((prev) => prev.slice(0, -1));
    setFilter('');
    setVisibleLimit(60);
  };

  // Query live data for the current folder level
  const folderData = useLiveQuery(async () => {
    // Root overview stats
    if (!current) {
      const [wordCount, bookmarkCount, rels] = await Promise.all([
        db.words.count(),
        db.bookmarks.count(),
        db.relations.toArray(),
      ]);
      const familySources = new Set(rels.map((r) => r.sourceWordId));
      return {
        mode: 'root' as const,
        wordCount,
        bookmarkCount,
        familyCount: familySources.size,
      };
    }

    if (current.kind === 'cefr-root') {
      const words = await db.words.toArray();
      const counts: Record<string, number> = {};
      for (const w of words) {
        counts[w.cefrLevel] = (counts[w.cefrLevel] ?? 0) + 1;
      }
      return { mode: 'cefr-root' as const, counts };
    }

    if (current.kind === 'cefr-level') {
      const words = await db.words.where('cefrLevel').equals(current.level).toArray();
      const byLetter: Record<string, number> = {};
      for (const w of words) {
        const ch = w.word[0]?.toUpperCase();
        if (ch && /[A-Z]/.test(ch)) {
          byLetter[ch] = (byLetter[ch] ?? 0) + 1;
        }
      }
      return { mode: 'letter-grid' as const, byLetter, total: words.length };
    }

    if (current.kind === 'az-root') {
      const words = await db.words.toArray();
      const byLetter: Record<string, number> = {};
      for (const w of words) {
        const ch = w.word[0]?.toUpperCase();
        if (ch && /[A-Z]/.test(ch)) {
          byLetter[ch] = (byLetter[ch] ?? 0) + 1;
        }
      }
      return { mode: 'letter-grid' as const, byLetter, total: words.length };
    }

    if (current.kind === 'cefr-letter' || current.kind === 'az-letter') {
      const lower = current.letter.toLowerCase();
      let words: WordRecord[];
      if (current.kind === 'cefr-letter') {
        words = (await db.words.where('cefrLevel').equals(current.level).toArray()).filter(
          (w) => w.id.startsWith(lower),
        );
      } else {
        words = await db.words
          .where('id')
          .between(lower, `${lower}\uffff`, true, true)
          .toArray();
      }
      words.sort((a, b) => a.word.localeCompare(b.word));

      const rels = await db.relations.toArray();
      const childCountMap = new Map<string, number>();
      for (const r of rels) {
        childCountMap.set(r.sourceWordId, (childCountMap.get(r.sourceWordId) ?? 0) + 1);
      }

      return { mode: 'word-files' as const, words, childCountMap };
    }

    if (current.kind === 'families-root') {
      const [rels, words] = await Promise.all([
        db.relations.toArray(),
        db.words.toArray(),
      ]);
      const wordMap = new Map(words.map((w) => [w.id, w]));
      const counts = new Map<string, number>();
      for (const r of rels) {
        counts.set(r.sourceWordId, (counts.get(r.sourceWordId) ?? 0) + 1);
      }
      const families = Array.from(counts.entries())
        .map(([wordId, childCount]) => ({
          word: wordMap.get(wordId),
          wordId,
          childCount,
        }))
        .filter((x) => Boolean(x.word))
        .sort((a, b) => b.childCount - a.childCount || a.wordId.localeCompare(b.wordId));

      return { mode: 'families-root' as const, families };
    }

    if (current.kind === 'word-folder') {
      const [parentWord, outgoing, allRels] = await Promise.all([
        db.words.get(current.wordId),
        db.relations.where('sourceWordId').equals(current.wordId).toArray(),
        db.relations.toArray(),
      ]);

      const childCountMap = new Map<string, number>();
      for (const r of allRels) {
        childCountMap.set(r.sourceWordId, (childCountMap.get(r.sourceWordId) ?? 0) + 1);
      }

      const targetIds = Array.from(new Set(outgoing.map((r) => r.targetWordId)));
      const targetWords = await db.words.bulkGet(targetIds);
      const targetWordMap = new Map<string, WordRecord>();
      targetWords.forEach((w) => {
        if (w) targetWordMap.set(w.id, w);
      });

      const items = outgoing.map((rel) => ({
        rel,
        word: targetWordMap.get(rel.targetWordId),
        grandchildCount: childCountMap.get(rel.targetWordId) ?? 0,
      }));

      return { mode: 'word-folder' as const, parentWord, items };
    }

    if (current.kind === 'bookmarks-root') {
      const bookmarks = await db.bookmarks.orderBy('createdAt').reverse().toArray();
      const words = (
        await db.words.bulkGet(bookmarks.map((b) => b.wordId))
      ).filter((w): w is WordRecord => Boolean(w));
      const rels = await db.relations.toArray();
      const childCountMap = new Map<string, number>();
      for (const r of rels) {
        childCountMap.set(r.sourceWordId, (childCountMap.get(r.sourceWordId) ?? 0) + 1);
      }
      return { mode: 'word-files' as const, words, childCountMap };
    }

    return null;
  }, [current]);

  const openWordInGraph = async (wordId: string) => {
    await resetGraphToWord(wordId);
    setExplorerView('graph');
  };

  const filteredWords = useMemo(() => {
    if (folderData?.mode !== 'word-files') return [];
    const q = filter.trim().toLowerCase();
    if (!q) return folderData.words;
    return folderData.words.filter((w) => w.word.toLowerCase().includes(q));
  }, [folderData, filter]);

  const filteredFamilies = useMemo(() => {
    if (folderData?.mode !== 'families-root') return [];
    const q = filter.trim().toLowerCase();
    if (!q) return folderData.families;
    return folderData.families.filter((f) => f.wordId.includes(q));
  }, [folderData, filter]);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50">
      {/* Breadcrumb Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm">
          {path.length > 0 && (
            <button
              type="button"
              onClick={goBack}
              aria-label="ย้อนกลับโฟลเดอร์ก่อนหน้า"
              className="mr-1 flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => jumpToCrumb(-1)}
            className={[
              'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold transition',
              path.length === 0
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            ].join(' ')}
          >
            <FolderOpen className="h-4 w-4" />
            เลือกหมวดคำศัพท์
          </button>

          {path.map((crumb, idx) => (
            <div key={`${crumb.kind}-${idx}`} className="flex items-center gap-1">
              <ChevronRight className="h-4 w-4 text-slate-400" />
              <button
                type="button"
                onClick={() => jumpToCrumb(idx)}
                className={[
                  'rounded-lg px-2 py-1 font-semibold transition',
                  idx === path.length - 1
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                ].join(' ')}
              >
                {crumb.label}
              </button>
            </div>
          ))}
        </div>

        {(folderData?.mode === 'word-files' || folderData?.mode === 'families-root') && (
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setVisibleLimit(60);
              }}
              placeholder="กรองในโฟลเดอร์นี้..."
              className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Folder Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-5xl">
          {/* LEVEL 0: Root Folder Picker */}
          {folderData?.mode === 'root' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  เลือกโฟลเดอร์คำศัพท์ที่ต้องการสำรวจ
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  เจาะเข้าไปทีละโฟลเดอร์จนถึงไฟล์คำศัพท์เพื่ออ่านคำอธิบาย หรือกดเปิดเป็น Mind Map Graph ได้ทุกเมื่อ
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    pushCrumb({ kind: 'cefr-root', label: 'CEFR Levels' })
                  }
                  className="group flex min-h-[104px] items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-indigo-400 hover:shadow-sm"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        CEFR Levels (A1 – C1)
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      แยกโฟลเดอร์ตามระดับความยาก A1 → A2 → B1 → B2 → C1 แล้วเจาะต่อตามตัวอักษร A–Z
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    pushCrumb({ kind: 'families-root', label: 'Word Families' })
                  }
                  className="group flex min-h-[104px] items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-emerald-400 hover:shadow-sm"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition">
                    <GitFork className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        Word Families ({folderData.familyCount.toLocaleString()} โฟลเดอร์)
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      เจาะตระกูลคำที่แตกแขนงได้หลายชั้น (เช่น value → valuable → invaluable / valuably)
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    pushCrumb({ kind: 'az-root', label: 'A–Z Dictionary' })
                  }
                  className="group flex min-h-[104px] items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-amber-400 hover:shadow-sm"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition">
                    <Library className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        A–Z Dictionary ({folderData.wordCount.toLocaleString()} คำในเครื่อง)
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-amber-600" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      เลือกโฟลเดอร์ตัวอักษร A ถึง Z เพื่อเปิดดูคำศัพท์ทีละหมวด (หรือพิมพ์ค้นหาจากคลัง 108,094 คำด้านบน)
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    pushCrumb({ kind: 'bookmarks-root', label: 'Bookmarks' })
                  }
                  className="group flex min-h-[104px] items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-sky-400 hover:shadow-sm"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white transition">
                    <Bookmark className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        Bookmarks ({folderData.bookmarkCount} คำ)
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-sky-600" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      โฟลเดอร์คำศัพท์ที่คุณบันทึกเก็บไว้สำหรับทบทวนและขยายต่อ
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* LEVEL 1: CEFR Level Folders */}
          {folderData?.mode === 'cefr-root' && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CEFR_META.map((item) => (
                <button
                  key={item.level}
                  type="button"
                  onClick={() =>
                    pushCrumb({
                      kind: 'cefr-level',
                      level: item.level,
                      label: item.level,
                    })
                  }
                  className="group flex min-h-[88px] items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-400 hover:shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    <Folder className="h-8 w-8 shrink-0 text-indigo-500 group-hover:text-indigo-600" />
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500">{item.subtitle}</div>
                      <div className="mt-1 text-[11px] font-semibold text-indigo-600">
                        {(folderData.counts[item.level] ?? 0).toLocaleString()} คำ
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          )}

          {/* LEVEL 2: A-Z Letter Subfolders */}
          {folderData?.mode === 'letter-grid' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-500">
                เลือกโฟลเดอร์ตัวอักษร (รวม {folderData.total.toLocaleString()} คำ)
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-9">
                {ALPHABET.map((letter) => {
                  const count = folderData.byLetter[letter] ?? 0;
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={count === 0}
                      onClick={() => {
                        if (current?.kind === 'cefr-level') {
                          pushCrumb({
                            kind: 'cefr-letter',
                            level: current.level,
                            letter,
                            label: `โฟลเดอร์ ${letter}`,
                          });
                        } else {
                          pushCrumb({
                            kind: 'az-letter',
                            letter,
                            label: `โฟลเดอร์ ${letter}`,
                          });
                        }
                      }}
                      className="flex min-h-[76px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-2.5 transition hover:border-indigo-400 hover:bg-indigo-50/40 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Folder className="h-5 w-5 text-amber-500" />
                      <span className="mt-1 text-base font-bold text-slate-900">
                        {letter}
                      </span>
                      <span className="text-[10px] font-medium text-slate-500">
                        {count} คำ
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* LEVEL 1 (Word Families): Parent Word Folders */}
          {folderData?.mode === 'families-root' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-500">
                คลิกโฟลเดอร์คำศัพท์เพื่อเจาะดูคำที่แตกแขนงออกไปด้านใน ({filteredFamilies.length.toLocaleString()} โฟลเดอร์)
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredFamilies.slice(0, visibleLimit).map(({ word, wordId, childCount }) => (
                  <div
                    key={wordId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-emerald-400"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        pushCrumb({
                          kind: 'word-folder',
                          wordId,
                          label: word?.word ?? wordId,
                        })
                      }
                      className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <Folder className="h-6 w-6 shrink-0 text-emerald-500" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {word?.word ?? wordId}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {childCount} คำที่เชื่อมโยง • {word?.cefrLevel ?? 'Unknown'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      title="อ่านคำอธิบายคำนี้"
                      onClick={() => selectWord(wordId)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-indigo-600 hover:text-white"
                    >
                      <FileText className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {filteredFamilies.length > visibleLimit && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 60)}
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    แสดงโฟลเดอร์เพิ่มอีก 60 รายการ
                  </button>
                </div>
              )}
            </div>
          )}

          {/* NESTED WORD FOLDER: Drill into related words -> further folders or files */}
          {folderData?.mode === 'word-folder' && (
            <div className="space-y-4">
              {/* Parent File Summary Bar */}
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200 bg-white p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <FolderOpen className="h-5 w-5 text-indigo-600" />
                    <span className="text-base font-bold text-slate-900">
                      {folderData.parentWord?.word ?? current?.label}
                    </span>
                    {folderData.parentWord?.ipa && (
                      <span className="font-mono text-xs text-indigo-600">
                        {folderData.parentWord.ipa}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    พบ {folderData.items.length} ความสัมพันธ์ภายในโฟลเดอร์นี้ — คลิกไฟล์เพื่ออ่านคำอธิบาย หรือกดโฟลเดอร์เพื่อเจาะลึกลงไปอีกชั้น
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => selectWord(current!.kind === 'word-folder' ? current.wordId : null)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    อ่านคำอธิบาย
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void openWordInGraph(
                        current!.kind === 'word-folder' ? current.wordId : 'value',
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Network className="h-3.5 w-3.5" />
                    เปิดใน Graph
                  </button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {folderData.items.map(({ rel, word, grandchildCount }) => {
                  const meta = RELATION_CATEGORY_META[rel.category];
                  const isSelected = selectedWordId === rel.targetWordId;
                  return (
                    <div
                      key={rel.id}
                      className={[
                        'flex flex-col justify-between rounded-xl border bg-white p-3.5 transition',
                        isSelected
                          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 hover:border-indigo-300',
                      ].join(' ')}
                    >
                      <button
                        type="button"
                        onClick={() => selectWord(rel.targetWordId)}
                        className="text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {grandchildCount > 0 ? (
                              <Folder className="h-5 w-5 shrink-0 text-emerald-500" />
                            ) : (
                              <FileText className="h-5 w-5 shrink-0 text-slate-400" />
                            )}
                            <span className="text-sm font-bold text-slate-900">
                              {word?.word ?? rel.targetWordId}
                            </span>
                          </div>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                          >
                            {RELATION_TYPE_LABELS[rel.relationType]}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-500">
                          {rel.evidence}
                        </p>
                      </button>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => selectWord(rel.targetWordId)}
                          className="text-xs font-semibold text-indigo-600 hover:underline"
                        >
                          เปิดไฟล์คำอธิบาย
                        </button>
                        {grandchildCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              pushCrumb({
                                kind: 'word-folder',
                                wordId: rel.targetWordId,
                                label: word?.word ?? rel.targetWordId,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white"
                          >
                            เจาะต่อ ({grandchildCount})
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* LEVEL 3: Word Files inside Letter / Bookmark folder */}
          {folderData?.mode === 'word-files' && (
            <div className="space-y-3">
              {filteredWords.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  ไม่พบคำศัพท์ในโฟลเดอร์นี้
                </div>
              ) : (
                <>
                  <div className="text-xs text-slate-500">
                    คลิกไฟล์คำศัพท์ (📄) เพื่ออ่านคำอธิบายเต็มใน Word Inspector หรือกด &ldquo;เจาะต่อ&rdquo; / &ldquo;Graph&rdquo;
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredWords.slice(0, visibleLimit).map((w) => {
                      const childCount = folderData.childCountMap.get(w.id) ?? 0;
                      const isSelected = selectedWordId === w.id;
                      return (
                        <div
                          key={w.id}
                          className={[
                            'flex items-center justify-between gap-2 rounded-xl border bg-white p-3 transition',
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/20'
                              : 'border-slate-200 hover:border-indigo-300',
                          ].join(' ')}
                        >
                          <button
                            type="button"
                            onClick={() => selectWord(w.id)}
                            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <FileText className="h-5 w-5 shrink-0 text-indigo-500" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-slate-900">
                                {w.word}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                {w.ipa && <span className="truncate font-mono">{w.ipa}</span>}
                                {w.cefrLevel !== 'Unknown' && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.2 font-semibold text-slate-700">
                                    {w.cefrLevel}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            {childCount > 0 && (
                              <button
                                type="button"
                                title={`เจาะดู ${childCount} คำที่เชื่อมโยง`}
                                onClick={() =>
                                  pushCrumb({
                                    kind: 'word-folder',
                                    wordId: w.id,
                                    label: w.word,
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white"
                              >
                                <Folder className="h-3.5 w-3.5" />
                                {childCount}
                              </button>
                            )}
                            <button
                              type="button"
                              title="เปิดใน Mind Map Graph"
                              onClick={() => void openWordInGraph(w.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-indigo-600 hover:text-white"
                            >
                              <Network className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {filteredWords.length > visibleLimit && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((n) => n + 60)}
                        className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        แสดงเพิ่มอีก 60 คำ ({visibleLimit.toLocaleString()} / {filteredWords.length.toLocaleString()})
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
