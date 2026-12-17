import { useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { db, ensureUserSettings, getAllTableCounts } from '../../db/database';
import {
  executeRestore,
  exportBackupAndDownload,
  getBackupStatus,
  parseAndValidateBackupJson,
  type RestoreMode,
  type RestorePreview,
  type RestoreResult,
} from '../../services/backupService';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';

export function SettingsPage() {
  const { setMaxNodesLimit, initializeWorkspace } = useWorkspaceStore();

  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);
  const [busy, setBusy] = useState(false);

  const info = useLiveQuery(async () => {
    const [counts, settings] = await Promise.all([
      getAllTableCounts(),
      ensureUserSettings(),
    ]);
    return { counts, settings };
  }, []);

  const backupStatus = info?.settings ? getBackupStatus(info.settings) : null;

  const handleExport = async () => {
    setBusy(true);
    setExportMessage(null);
    try {
      const { backup, filename } = await exportBackupAndDownload();
      setExportMessage(
        `สำรองข้อมูลเรียบร้อย: ${filename} (${backup.counts.words} คำ, ${backup.counts.relations} ความสัมพันธ์, ${backup.counts.flashcards} flashcards, ${backup.counts.graphLayouts} graph layout)`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreResult(null);
    const text = await file.text();
    const preview = await parseAndValidateBackupJson(text);
    setRestorePreview(preview);
    e.target.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview?.valid || !restorePreview.backup) return;
    setBusy(true);
    try {
      const result = await executeRestore(restorePreview.backup, restoreMode);
      setRestoreResult(result);
      if (result.success) {
        setRestorePreview(null);
        await initializeWorkspace();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSafetySnapshot = () => {
    if (!restoreResult?.safetySnapshot) return;
    const blob = new Blob([JSON.stringify(restoreResult.safetySnapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `word-expansion-pre-restore-safety-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Settings, Backup &amp; Restore
          </h1>
          <p className="text-xs text-slate-500">
            ข้อมูลทั้งหมดเก็บอยู่ใน IndexedDB ของ Browser บนเครื่องคุณเท่านั้น — ไม่ส่งขึ้น Server หรือ GitHub
          </p>
        </div>

        {/* Backup Status Banner */}
        {backupStatus && (
          <div
            className={[
              'flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center',
              backupStatus.needsBackup
                ? 'border-amber-200 bg-amber-50'
                : 'border-emerald-200 bg-emerald-50',
            ].join(' ')}
          >
            <div className="flex items-start gap-3">
              {backupStatus.needsBackup ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              ) : (
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              )}
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {backupStatus.needsBackup
                    ? 'ควรสำรองข้อมูลเป็นไฟล์ JSON'
                    : 'สถานะ Backup เป็นปัจจุบัน'}
                </div>
                <p className="text-xs text-slate-700">{backupStatus.reason}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Backup ล่าสุด:{' '}
                  {info?.settings.lastBackupAt
                    ? new Date(info.settings.lastBackupAt).toLocaleString('th-TH')
                    : 'ยังไม่เคยดาวน์โหลดไฟล์ Backup'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExport()}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Backup Now (.json)
            </button>
          </div>
        )}

        {exportMessage && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            {exportMessage}
          </div>
        )}

        {/* Current Local DB Overview */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Database className="h-4 w-4 text-indigo-600" />
            Local IndexedDB Inventory (11 Tables)
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {info &&
              Object.entries(info.counts).map(([table, count]) => (
                <div
                  key={table}
                  className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
                >
                  <div className="text-[11px] font-medium text-slate-500">{table}</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900">{count}</div>
                </div>
              ))}
          </div>
        </section>

        {/* Restore Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Upload className="h-4 w-4 text-indigo-600" />
            Restore จากไฟล์ Backup JSON
          </div>
          <p className="text-xs text-slate-600">
            ระบบจะตรวจสอบโครงสร้าง JSON, Schema Version, Checksum และจำนวนรายการก่อนนำเข้าทุกครั้ง พร้อมสร้าง Safety Snapshot ของข้อมูลเดิมก่อนเขียนลง IndexedDB
          </p>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40">
            <Upload className="h-4 w-4 text-indigo-600" />
            <span>เลือกไฟล์ Backup (.json) จากเครื่องของคุณ</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
          </label>

          {/* Validation Errors */}
          {restorePreview && !restorePreview.valid && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-1">
              <div className="font-bold">ไม่สามารถนำเข้าไฟล์นี้ได้ (ฐานข้อมูลเดิมไม่ถูกแก้ไข):</div>
              {restorePreview.errors.map((err, i) => (
                <div key={i}>• {err}</div>
              ))}
            </div>
          )}

          {/* Valid Pre-flight Summary */}
          {restorePreview?.valid && restorePreview.backup && (
            <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-indigo-950">
                  ตรวจสอบไฟล์ผ่านแล้ว (Schema v{restorePreview.backup.schemaVersion} • Checksum OK)
                </div>
                <div className="text-xs text-indigo-700">
                  สร้างเมื่อ:{' '}
                  {new Date(restorePreview.backup.exportedAt).toLocaleString('th-TH')}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-white p-2.5">
                  <div className="text-slate-500">Words</div>
                  <div className="font-bold text-slate-900">
                    {restorePreview.backup.counts.words}{' '}
                    <span className="font-normal text-slate-400">
                      (ซ้ำ {restorePreview.duplicateCounts?.words ?? 0})
                    </span>
                  </div>
                </div>
                <div className="rounded-lg bg-white p-2.5">
                  <div className="text-slate-500">Relations</div>
                  <div className="font-bold text-slate-900">
                    {restorePreview.backup.counts.relations}{' '}
                    <span className="font-normal text-slate-400">
                      (ซ้ำ {restorePreview.duplicateCounts?.relations ?? 0})
                    </span>
                  </div>
                </div>
                <div className="rounded-lg bg-white p-2.5">
                  <div className="text-slate-500">Bookmarks</div>
                  <div className="font-bold text-slate-900">
                    {restorePreview.backup.counts.bookmarks}
                  </div>
                </div>
                <div className="rounded-lg bg-white p-2.5">
                  <div className="text-slate-500">Flashcards</div>
                  <div className="font-bold text-slate-900">
                    {restorePreview.backup.counts.flashcards}
                  </div>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRestoreMode('merge')}
                  className={[
                    'rounded-xl border p-3 text-left text-xs transition',
                    restoreMode === 'merge'
                      ? 'border-indigo-600 bg-white ring-2 ring-indigo-500/20'
                      : 'border-slate-200 bg-white/70',
                  ].join(' ')}
                >
                  <div className="font-bold text-slate-900">Merge (แนะนำ)</div>
                  <div className="mt-0.5 text-slate-500">
                    รวมข้อมูลใหม่เข้ากับฐานข้อมูลเดิมโดยไม่สร้างรายการซ้ำ
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRestoreMode('replace')}
                  className={[
                    'rounded-xl border p-3 text-left text-xs transition',
                    restoreMode === 'replace'
                      ? 'border-rose-600 bg-white ring-2 ring-rose-500/20'
                      : 'border-slate-200 bg-white/70',
                  ].join(' ')}
                >
                  <div className="font-bold text-rose-700">Replace All</div>
                  <div className="mt-0.5 text-slate-500">
                    แทนที่ข้อมูลเดิมทั้งหมดด้วยข้อมูลจากไฟล์ Backup นี้
                  </div>
                </button>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRestorePreview(null)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmRestore()}
                  className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  ยืนยัน Restore ({restoreMode === 'merge' ? 'Merge' : 'Replace'})
                </button>
              </div>
            </div>
          )}

          {/* Post-restore Verification */}
          {restoreResult && (
            <div
              className={[
                'rounded-xl border p-4 text-xs space-y-2',
                restoreResult.success
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900',
              ].join(' ')}
            >
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4" />
                {restoreResult.success
                  ? `Restore (${restoreResult.mode}) สำเร็จและตรวจสอบความสมบูรณ์แล้ว`
                  : `Restore ล้มเหลว (Rollback กลับข้อมูลเดิมแล้ว): ${restoreResult.error}`}
              </div>
              <div>
                หลัง Restore: {restoreResult.postRestoreCounts.words} คำ,{' '}
                {restoreResult.postRestoreCounts.relations} ความสัมพันธ์,{' '}
                {restoreResult.postRestoreCounts.bookmarks} bookmarks,{' '}
                {restoreResult.postRestoreCounts.flashcards} flashcards
              </div>
              <button
                type="button"
                onClick={handleDownloadSafetySnapshot}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="h-3.5 w-3.5" />
                ดาวน์โหลด Safety Snapshot ก่อน Restore
              </button>
            </div>
          )}
        </section>

        {/* Graph Performance Settings */}
        {info?.settings && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <HardDrive className="h-4 w-4 text-indigo-600" />
              Graph &amp; Local Preferences
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ขีดจำกัดจำนวน Node สูงสุดในกราฟ ({info.settings.maxTotalNodes} คำ)
                </label>
                <input
                  type="range"
                  min={20}
                  max={150}
                  step={10}
                  value={info.settings.maxTotalNodes}
                  onChange={(e) => void setMaxNodesLimit(Number(e.target.value))}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  แจ้งเตือน Backup ทุกกี่วัน ({info.settings.backupReminderDays} วัน)
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={info.settings.backupReminderDays}
                  onChange={async (e) => {
                    const days = Math.max(1, Number(e.target.value) || 7);
                    await db.userSettings.put({
                      ...info.settings,
                      backupReminderDays: days,
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
