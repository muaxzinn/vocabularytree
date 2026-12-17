import { useState } from 'react';
import { Award, CheckCircle2, Play, RotateCcw, XCircle } from 'lucide-react';
import {
  generateQuizQuestions,
  recordLearningAttempt,
  type QuizQuestion,
} from '../../services/learningService';

const QUIZ_MODES: Array<{
  id: QuizQuestion['mode'];
  title: string;
  desc: string;
}> = [
  {
    id: 'meaning',
    title: 'Vocabulary Quiz',
    desc: 'ทดสอบความหมายของคำศัพท์จากคลังในเครื่องของคุณ',
  },
  {
    id: 'formation',
    title: 'Word Formation Quiz',
    desc: 'ทดสอบการแตกคำ (Prefix / Suffix / Derivation / Word Family)',
  },
  {
    id: 'synonym_antonym',
    title: 'Synonym / Antonym Quiz',
    desc: 'ทดสอบคำเหมือนและคำตรงข้ามที่มีหลักฐานรองรับ',
  },
];

export function QuizPage() {
  const [mode, setMode] = useState<QuizQuestion['mode']>('meaning');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const startQuiz = async (chosenMode: QuizQuestion['mode']) => {
    setMode(chosenMode);
    const qs = await generateQuizQuestions(chosenMode, 6);
    setQuestions(qs);
    setCurrentIdx(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  };

  const current = questions[currentIdx];

  const handleAnswer = async (option: string) => {
    if (!current || selected !== null) return;
    setSelected(option);
    const isCorrect = option === current.correctAnswer;
    if (isCorrect) setScore((s) => s + 1);
    await recordLearningAttempt(current.wordId, isCorrect);
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      setFinished(true);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelected(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Vocabulary & Word Formation Quiz</h1>
          <p className="text-xs text-slate-500">
            แบบทดสอบที่สร้างจากข้อมูลคำศัพท์และความสัมพันธ์ในเครื่องของคุณโดยตรง (บันทึกผลลง Learning Progress)
          </p>
        </div>

        {/* Mode selector */}
        <div className="grid gap-3 sm:grid-cols-3">
          {QUIZ_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => void startQuiz(m.id)}
              className={[
                'rounded-2xl border p-4 text-left transition',
                mode === m.id && questions.length > 0
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-200 bg-white hover:border-indigo-300',
              ].join(' ')}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">{m.title}</span>
                <Play className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-1 text-xs text-slate-500">{m.desc}</p>
            </button>
          ))}
        </div>

        {/* Active Quiz */}
        {questions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            เลือกโหมดแบบทดสอบด้านบนเพื่อเริ่มทำ Quiz
          </div>
        ) : finished ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <Award className="mx-auto h-12 w-12 text-indigo-600" />
            <h2 className="mt-3 text-xl font-bold text-slate-900">
              คะแนนของคุณ: {score} / {questions.length}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              บันทึกผลการเรียนรู้ลง Local Database เรียบร้อยแล้ว
            </p>
            <button
              type="button"
              onClick={() => void startQuiz(mode)}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <RotateCcw className="h-4 w-4" />
              ทำใหม่อีกครั้ง
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>
                ข้อที่ {currentIdx + 1} จาก {questions.length}
              </span>
              <span>คะแนน: {score}</span>
            </div>

            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                {current.prompt}
              </h2>
              {current.hint && (
                <p className="mt-1 text-xs text-slate-500">คำใบ้: {current.hint}</p>
              )}
            </div>

            <div className="space-y-2.5">
              {current.options.map((opt) => {
                const isSelected = selected === opt;
                const isCorrect = opt === current.correctAnswer;
                let style = 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300';
                if (selected !== null) {
                  if (isCorrect) {
                    style = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                  } else if (isSelected) {
                    style = 'border-rose-500 bg-rose-50 text-rose-900';
                  } else {
                    style = 'border-slate-100 bg-slate-50 text-slate-400';
                  }
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={selected !== null}
                    onClick={() => void handleAnswer(opt)}
                    className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${style}`}
                  >
                    <span>{opt}</span>
                    {selected !== null && isCorrect && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    {selected !== null && isSelected && !isCorrect && (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {selected !== null && (
              <div className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center">
                <p className="text-xs leading-relaxed text-slate-700">
                  {current.explanation}
                </p>
                <button
                  type="button"
                  onClick={handleNext}
                  className="min-h-[42px] shrink-0 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {currentIdx + 1 >= questions.length ? 'ดูสรุปผล' : 'ข้อถัดไป'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
