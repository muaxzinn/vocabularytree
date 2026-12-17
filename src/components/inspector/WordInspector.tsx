import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Edit3,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { db, deleteWordCascade } from '../../db/database';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  addCustomRelation,
  lookupAndCacheWord,
  updateWordDetails,
} from '../../services/vocabularyEngine';
import {
  createFlashcardFromWord,
  toggleBookmark,
} from '../../services/learningService';
import {
  RELATION_CATEGORY_META,
  RELATION_TYPE_LABELS,
  type CEFRLevel,
  type RelationCategory,
  type RelationType,
} from '../../types/vocabulary';

const CEFR_OPTIONS: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Unknown'];

export function WordInspector() {
  const {
    selectedWordId,
    inspectorOpen,
    setInspectorOpen,
    expandWordNode,
    selectWord,
    searchAndAddWord,
  } = useWorkspaceStore();

  const [editing, setEditing] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [editCefr, setEditCefr] = useState<CEFRLevel>('Unknown');
  const [editPron, setEditPron] = useState('');
  const [addingRel, setAddingRel] = useState(false);
  const [relTarget, setRelTarget] = useState('');
  const [relCategory, setRelCategory] = useState<RelationCategory>('morphological');
  const [relType, setRelType] = useState<RelationType>('derivation');
  const [relEvidence, setRelEvidence] = useState('');
  const [fetchingOnline, setFetchingOnline] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const bundle = useLiveQuery(async () => {
    if (!selectedWordId) return null;
    const word = await db.words.get(selectedWordId);
    if (!word) return null;
    const [senses, examples, outgoing, incoming, bookmark, flashcard, rootInfo] =
      await Promise.all([
        db.senses.where('wordId').equals(selectedWordId).sortBy('order'),
        db.examples.where('wordId').equals(selectedWordId).toArray(),
        db.relations.where('sourceWordId').equals(selectedWordId).toArray(),
        db.relations.where('targetWordId').equals(selectedWordId).toArray(),
        db.bookmarks.where('wordId').equals(selectedWordId).first(),
        db.flashcards.where('wordId').equals(selectedWordId).first(),
        word.root ? db.roots.get(word.root) : Promise.resolve(undefined),
      ]);
    return {
      word,
      senses,
      examples,
      relations: [...outgoing, ...incoming],
      bookmark,
      flashcard,
      rootInfo,
    };
  }, [selectedWordId]);

  if (!inspectorOpen) return null;

  const playAudio = (audioUrl: string | null, wordText: string) => {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      void audio.play().catch(() => {
        if ('speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(wordText);
          utter.lang = 'en-US';
          window.speechSynthesis.speak(utter);
        }
      });
      return;
    }
    if ('speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(wordText);
      utter.lang = 'en-US';
      window.speechSynthesis.speak(utter);
    }
  };

  const handleStartEdit = () => {
    if (!bundle) return;
    setEditNotes(bundle.word.usageNotes ?? '');
    setEditCefr(bundle.word.cefrLevel);
    setEditPron(bundle.word.pronunciation ?? '');
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!bundle) return;
    await updateWordDetails(bundle.word.id, {
      usageNotes: editNotes.trim() || null,
      cefrLevel: editCefr,
      pronunciation: editPron.trim() || null,
    });
    setEditing(false);
    setFeedback('บันทึกการแก้ไขลง IndexedDB แล้ว');
    setTimeout(() => setFeedback(null), 2500);
  };

  const handleFetchOnline = async () => {
    if (!bundle) return;
    setFetchingOnline(true);
    try {
      const res = await lookupAndCacheWord(bundle.word.id, { forceOnline: true });
      setFeedback(
        res?.fetchedOnline
          ? 'อัปเดตข้อมูลจากพจนานุกรมออนไลน์และบันทึก Offline แล้ว'
          : 'ไม่สามารถเชื่อมต่อออนไลน์ได้ในขณะนี้',
      );
    } finally {
      setFetchingOnline(false);
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  const handleAddRelation = async () => {
    if (!bundle || !relTarget.trim()) return;
    try {
      await addCustomRelation({
        sourceWord: bundle.word.id,
        targetWord: relTarget,
        category: relCategory,
        relationType: relType,
        evidence: relEvidence,
      });
      setRelTarget('');
      setRelEvidence('');
      setAddingRel(false);
      setFeedback('เพิ่มความสัมพันธ์ลงฐานข้อมูลแล้ว — กด Expand เพื่อแสดงในกราฟ');
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'เพิ่มความสัมพันธ์ไม่สำเร็จ');
    }
  };

  const handleDeleteWord = async () => {
    if (!bundle) return;
    await deleteWordCascade(bundle.word.id);
    selectWord(null);
  };

  return (
    <aside
      aria-label="Word Inspector"
      className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:w-[380px] xl:w-[410px]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Word Inspector
        </div>
        <button
          type="button"
          onClick={() => setInspectorOpen(false)}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          aria-label="Close inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!bundle ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-sm text-slate-500">
          <p className="font-medium text-slate-700">เลือกคำศัพท์จากกราฟ</p>
          <p className="mt-1 text-xs">
            คลิกที่คำศัพท์ใดก็ได้เพื่อดูคำนิยาม IPA รากศัพท์ ความสัมพันธ์ และตัวอย่างประโยค
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
            >
              {feedback}
            </div>
          )}

          {/* Header */}
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  {bundle.word.word}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                  {bundle.word.ipa && (
                    <span className="font-mono text-indigo-700">{bundle.word.ipa}</span>
                  )}
                  {bundle.word.pronunciation && (
                    <span className="text-xs text-slate-500">
                      ({bundle.word.pronunciation})
                    </span>
                  )}
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    CEFR: {bundle.word.cefrLevel}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => playAudio(bundle.word.audioUrl, bundle.word.word)}
                title="ออกเสียงคำศัพท์"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                <Volume2 className="h-5 w-5" />
              </button>
            </div>

            {/* Action buttons */}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void expandWordNode(bundle.word.id)}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                Expand Graph
              </button>

              <button
                type="button"
                onClick={async () => {
                  const saved = await toggleBookmark(bundle.word.id);
                  setFeedback(saved ? 'เพิ่มเข้า Bookmarks แล้ว' : 'นำออกจาก Bookmarks แล้ว');
                  setTimeout(() => setFeedback(null), 2000);
                }}
                className={[
                  'flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition',
                  bundle.bookmark
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                ].join(' ')}
              >
                {bundle.bookmark ? (
                  <BookmarkCheck className="h-4 w-4" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                {bundle.bookmark ? 'Saved' : 'Bookmark'}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await createFlashcardFromWord(bundle.word.id);
                  setFeedback('เพิ่มลง Flashcards สำหรับทบทวนแล้ว');
                  setTimeout(() => setFeedback(null), 2000);
                }}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Layers className="h-4 w-4" />
                {bundle.flashcard ? 'In Cards' : '+ Flashcard'}
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={fetchingOnline}
                onClick={() => void handleFetchOnline()}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${fetchingOnline ? 'animate-spin' : ''}`} />
                ดึงข้อมูลออนไลน์เพิ่ม
              </button>
              <button
                type="button"
                onClick={handleStartEdit}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                แก้ไขโน้ต
              </button>
              <button
                type="button"
                onClick={() => setAddingRel((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                เชื่อมคำเอง
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteWord()}
                title="ลบคำศัพท์นี้จากฐานข้อมูลในเครื่อง"
                className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Edit panel */}
          {editing && (
            <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
              <div className="text-xs font-semibold text-indigo-900">แก้ไขรายละเอียดส่วนตัว</div>
              <div>
                <label className="block text-xs text-slate-600">Pronunciation Hint</label>
                <input
                  value={editPron}
                  onChange={(e) => setEditPron(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  placeholder="เช่น VAL-yoo"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600">CEFR Level</label>
                <select
                  value={editCefr}
                  onChange={(e) => setEditCefr(e.target.value as CEFRLevel)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  {CEFR_OPTIONS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600">Usage Notes / บันทึกส่วนตัว</label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveEdit()}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  บันทึก
                </button>
              </div>
            </div>
          )}

          {/* Add custom relation */}
          {addingRel && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-semibold text-slate-800">
                เพิ่มความสัมพันธ์ใหม่จาก "{bundle.word.word}"
              </div>
              <input
                value={relTarget}
                onChange={(e) => setRelTarget(e.target.value)}
                placeholder="คำศัพท์ปลายทาง เช่น priceless"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={relCategory}
                  onChange={(e) => setRelCategory(e.target.value as RelationCategory)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="morphological">Morphological</option>
                  <option value="semantic">Semantic</option>
                  <option value="lexical">Lexical</option>
                  <option value="grammar">Grammar</option>
                </select>
                <select
                  value={relType}
                  onChange={(e) => setRelType(e.target.value as RelationType)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {Object.entries(RELATION_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={relEvidence}
                onChange={(e) => setRelEvidence(e.target.value)}
                placeholder="หลักฐาน / เหตุผลความสัมพันธ์"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddingRel(false)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                >
                  ปิด
                </button>
                <button
                  type="button"
                  onClick={() => void handleAddRelation()}
                  className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
                >
                  บันทึกความสัมพันธ์
                </button>
              </div>
            </div>
          )}

          {/* Senses / Definitions */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Definitions & Word Senses ({bundle.senses.length})
            </h3>
            {bundle.senses.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500">
                ยังไม่มีคำนิยามที่ยืนยันในฐานข้อมูลเครื่อง — กด &ldquo;ดึงข้อมูลออนไลน์เพิ่ม&rdquo; เมื่อมีอินเทอร์เน็ต
              </p>
            ) : (
              bundle.senses.map((sense) => (
                <div
                  key={sense.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800">
                      {sense.partOfSpeech}
                    </span>
                    <span className="text-[11px] text-slate-400">{sense.source}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800">{sense.definition}</p>
                  {sense.thaiMeaning ? (
                    <p className="text-sm font-medium text-indigo-900">
                      ความหมายไทย: {sense.thaiMeaning}
                    </p>
                  ) : (
                    <p className="text-xs italic text-slate-400">
                      ยังไม่มีคำแปลไทยที่มีแหล่งอ้างอิง
                    </p>
                  )}

                  {sense.wordForms.length > 0 && (
                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-700">Word Forms: </span>
                      {sense.wordForms.join(', ')}
                    </div>
                  )}

                  {sense.collocations.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {sense.collocations.map((col) => (
                        <span
                          key={col}
                          className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800"
                        >
                          {col}
                        </span>
                      ))}
                    </div>
                  )}

                  {(sense.synonyms.length > 0 || sense.antonyms.length > 0) && (
                    <div className="flex flex-wrap gap-1.5 pt-1 text-xs">
                      {sense.synonyms.map((s) => (
                        <button
                          key={`syn-${s}`}
                          type="button"
                          onClick={() => void searchAndAddWord(s)}
                          className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 hover:bg-emerald-100"
                        >
                          ≈ {s}
                        </button>
                      ))}
                      {sense.antonyms.map((a) => (
                        <button
                          key={`ant-${a}`}
                          type="button"
                          onClick={() => void searchAndAddWord(a)}
                          className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-700 hover:bg-rose-100"
                        >
                          ≠ {a}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </section>

          {/* Morphology & Etymology */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Morphology & Word Origin
            </h3>
            <div className="rounded-xl border border-slate-200 p-3 text-xs space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-slate-50 p-2">
                  <div className="text-[10px] uppercase text-slate-400">Prefix</div>
                  <div className="mt-0.5 font-semibold text-slate-800">
                    {bundle.word.prefixes.length ? bundle.word.prefixes.join(', ') : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-indigo-50/70 p-2">
                  <div className="text-[10px] uppercase text-indigo-500">Root</div>
                  <div className="mt-0.5 font-semibold text-indigo-900">
                    {bundle.word.root ?? '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <div className="text-[10px] uppercase text-slate-400">Suffix</div>
                  <div className="mt-0.5 font-semibold text-slate-800">
                    {bundle.word.suffixes.length ? bundle.word.suffixes.join(', ') : '—'}
                  </div>
                </div>
              </div>

              {bundle.rootInfo && (
                <div className="rounded-lg bg-slate-50 p-2.5 text-slate-700">
                  <span className="font-semibold">Root &ldquo;{bundle.rootInfo.root}&rdquo;: </span>
                  {bundle.rootInfo.origin} — {bundle.rootInfo.meaning}
                  {bundle.rootInfo.thaiMeaning ? ` (${bundle.rootInfo.thaiMeaning})` : ''}
                </div>
              )}

              <div>
                <span className="font-semibold text-slate-700">Origin: </span>
                <span className="text-slate-600">
                  {bundle.word.wordOrigin ?? 'ยังไม่มีข้อมูลรากศัพท์ที่มีแหล่งอ้างอิง'}
                </span>
              </div>

              {bundle.word.usageNotes && (
                <div className="rounded-lg border border-sky-100 bg-sky-50/60 p-2.5 text-sky-900">
                  <span className="font-semibold">Usage Note: </span>
                  {bundle.word.usageNotes}
                </div>
              )}
            </div>
          </section>

          {/* Examples */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Example Sentences ({bundle.examples.length})
            </h3>
            {bundle.examples.length === 0 ? (
              <p className="text-xs text-slate-400">ยังไม่มีประโยคตัวอย่างที่มีแหล่งอ้างอิง</p>
            ) : (
              <div className="space-y-2">
                {bundle.examples.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-slate-200 p-3 text-sm"
                  >
                    <p className="text-slate-800">&ldquo;{ex.sentence}&rdquo;</p>
                    {ex.thaiTranslation && (
                      <p className="mt-1 text-xs text-slate-500">{ex.thaiTranslation}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Relations */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Verified Relations ({bundle.relations.length})
            </h3>
            {bundle.relations.length === 0 ? (
              <p className="text-xs text-slate-400">ยังไม่มีความสัมพันธ์ที่บันทึกไว้</p>
            ) : (
              <div className="space-y-1.5">
                {bundle.relations.slice(0, 16).map((rel) => {
                  const otherWord =
                    rel.sourceWordId === bundle.word.id
                      ? rel.targetWordId
                      : rel.sourceWordId;
                  const meta = RELATION_CATEGORY_META[rel.category];
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => void searchAndAddWord(otherWord)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-indigo-300 hover:bg-indigo-50/40"
                    >
                      <span className="text-sm font-medium text-slate-900">{otherWord}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                      >
                        {RELATION_TYPE_LABELS[rel.relationType]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Sources & Reliability */}
          <section className="border-t border-slate-100 pt-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              {bundle.word.reliability === 'verified' ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : bundle.word.reliability === 'api' ? (
                <Globe className="h-4 w-4 text-sky-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-indigo-600" />
              )}
              <span>
                Reliability:{' '}
                {bundle.word.reliability === 'verified'
                  ? 'Verified Lexicon'
                  : bundle.word.reliability === 'api'
                    ? 'Public Dictionary API (Cached Offline)'
                    : 'Personal Entry'}
              </span>
            </div>
            <ul className="mt-1.5 space-y-1 text-[11px] text-slate-500">
              {bundle.word.sources.map((src, i) => (
                <li key={`${src.name}-${i}`}>• {src.name}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </aside>
  );
}
