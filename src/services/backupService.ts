import {
  BACKUP_APP_NAME,
  BackupFileSchema,
  CURRENT_BACKUP_SCHEMA_VERSION,
  type BackupCounts,
  type BackupData,
  type BackupFile,
} from '../schemas/backupSchema';
import {
  db,
  ensureUserSettings,
  getAllTableCounts,
  type WordExpansionDB,
} from '../db/database';

export type RestoreMode = 'replace' | 'merge';

export interface RestorePreview {
  valid: boolean;
  errors: string[];
  backup?: BackupFile;
  currentCounts?: BackupCounts;
  incomingCounts?: BackupCounts;
  duplicateCounts?: {
    words: number;
    relations: number;
    bookmarks: number;
    flashcards: number;
  };
}

export interface RestoreResult {
  success: boolean;
  mode: RestoreMode;
  safetySnapshot: BackupFile;
  postRestoreCounts: BackupCounts;
  verified: boolean;
  error?: string;
}

/**
 * Deterministic FNV-1a 64-bit-like hex checksum for integrity verification (works offline & in jsdom without WebCrypto dependency).
 */
export function computeBackupChecksum(data: BackupData): string {
  const serialized = JSON.stringify(data);
  let h1 = 0xdeadbeef ^ serialized.length;
  let h2 = 0x41c6ce57 ^ serialized.length;
  for (let i = 0; i < serialized.length; i++) {
    const ch = serialized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0')
  );
}

export async function createBackupPayload(
  database: WordExpansionDB = db,
): Promise<BackupFile> {
  const [
    words,
    senses,
    relations,
    roots,
    examples,
    bookmarks,
    searchHistory,
    learningProgress,
    flashcards,
    graphLayouts,
    userSettings,
  ] = await Promise.all([
    database.words.toArray(),
    database.senses.toArray(),
    database.relations.toArray(),
    database.roots.toArray(),
    database.examples.toArray(),
    database.bookmarks.toArray(),
    database.searchHistory.toArray(),
    database.learningProgress.toArray(),
    database.flashcards.toArray(),
    database.graphLayouts.toArray(),
    database.userSettings.toArray(),
  ]);

  const data: BackupData = {
    words,
    senses,
    relations,
    roots,
    examples,
    bookmarks,
    searchHistory,
    learningProgress,
    flashcards,
    graphLayouts,
    userSettings,
  };

  const counts: BackupCounts = {
    words: words.length,
    senses: senses.length,
    relations: relations.length,
    roots: roots.length,
    examples: examples.length,
    bookmarks: bookmarks.length,
    searchHistory: searchHistory.length,
    learningProgress: learningProgress.length,
    flashcards: flashcards.length,
    graphLayouts: graphLayouts.length,
    userSettings: userSettings.length,
  };

  const payload: BackupFile = {
    appName: BACKUP_APP_NAME,
    schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    checksum: computeBackupChecksum(data),
    counts,
    data,
  };

  // Validate our own export before returning
  return BackupFileSchema.parse(payload);
}

export async function exportBackupAndDownload(
  database: WordExpansionDB = db,
): Promise<{ backup: BackupFile; filename: string }> {
  const backup = await createBackupPayload(database);
  const stamp = backup.exportedAt.replace(/[:.]/g, '-').slice(0, 19);
  const filename = `word-expansion-backup-${stamp}.json`;

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  // Record lastBackupAt only after the file download has been generated and triggered
  const settings = await ensureUserSettings(database);
  const now = new Date().toISOString();
  await database.userSettings.put({
    ...settings,
    lastBackupAt: now,
    updatedAt: now,
  });

  return { backup, filename };
}

export async function parseAndValidateBackupJson(
  rawJson: string,
  database: WordExpansionDB = db,
): Promise<RestorePreview> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      valid: false,
      errors: [
        `ไฟล์ JSON ไม่ถูกต้อง (Invalid JSON syntax): ${err instanceof Error ? err.message : 'Unknown error'}`,
      ],
    };
  }

  const zodResult = BackupFileSchema.safeParse(parsed);
  if (!zodResult.success) {
    const issues = zodResult.error.issues
      .slice(0, 8)
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`);
    return {
      valid: false,
      errors: ['โครงสร้างไฟล์ Backup ไม่ตรงตาม Schema:', ...issues],
    };
  }

  const backup = zodResult.data;

  // Verify checksum integrity
  const expectedChecksum = computeBackupChecksum(backup.data);
  if (backup.checksum !== expectedChecksum) {
    return {
      valid: false,
      errors: [
        'Checksum ไม่ตรงกับข้อมูลภายในไฟล์ (ไฟล์อาจถูกแก้ไขหรือเสียหายระหว่างการถ่ายโอน)',
      ],
    };
  }

  // Verify counts match actual array lengths
  const countMismatches: string[] = [];
  (Object.keys(backup.counts) as Array<keyof BackupCounts>).forEach((key) => {
    if (backup.counts[key] !== backup.data[key].length) {
      countMismatches.push(
        `จำนวน ${key} ไม่ตรงกัน (ระบุ ${backup.counts[key]} แต่พบ ${backup.data[key].length})`,
      );
    }
  });
  if (countMismatches.length > 0) {
    return {
      valid: false,
      errors: ['จำนวนข้อมูลในไฟล์ Backup ไม่สอดคล้องกัน:', ...countMismatches],
    };
  }

  const [currentCounts, existingWords, existingRels, existingBookmarks, existingCards] =
    await Promise.all([
      getAllTableCounts(database),
      database.words.toCollection().primaryKeys(),
      database.relations.toCollection().primaryKeys(),
      database.bookmarks.toArray(),
      database.flashcards.toCollection().primaryKeys(),
    ]);

  const wordSet = new Set(existingWords);
  const relSet = new Set(existingRels);
  const bookmarkWordSet = new Set(existingBookmarks.map((b) => b.wordId));
  const cardSet = new Set(existingCards);

  return {
    valid: true,
    errors: [],
    backup,
    currentCounts,
    incomingCounts: backup.counts,
    duplicateCounts: {
      words: backup.data.words.filter((w) => wordSet.has(w.id)).length,
      relations: backup.data.relations.filter((r) => relSet.has(r.id)).length,
      bookmarks: backup.data.bookmarks.filter((b) => bookmarkWordSet.has(b.wordId)).length,
      flashcards: backup.data.flashcards.filter((c) => cardSet.has(c.id)).length,
    },
  };
}

export async function executeRestore(
  backup: BackupFile,
  mode: RestoreMode,
  database: WordExpansionDB = db,
): Promise<RestoreResult> {
  // 1. Re-validate strictly before touching the DB
  const validated = BackupFileSchema.parse(backup);
  if (computeBackupChecksum(validated.data) !== validated.checksum) {
    throw new Error('Backup checksum verification failed before restore.');
  }

  // 2. Always capture a full safety snapshot of current DB BEFORE restore
  const safetySnapshot = await createBackupPayload(database);

  const allTables = [
    database.words,
    database.senses,
    database.relations,
    database.roots,
    database.examples,
    database.bookmarks,
    database.searchHistory,
    database.learningProgress,
    database.flashcards,
    database.graphLayouts,
    database.userSettings,
  ];

  try {
    await database.transaction('rw', allTables, async () => {
      if (mode === 'replace') {
        await Promise.all(allTables.map((table) => table.clear()));

        if (validated.data.words.length) await database.words.bulkPut(validated.data.words);
        if (validated.data.senses.length) await database.senses.bulkPut(validated.data.senses);
        if (validated.data.relations.length) await database.relations.bulkPut(validated.data.relations);
        if (validated.data.roots.length) await database.roots.bulkPut(validated.data.roots);
        if (validated.data.examples.length) await database.examples.bulkPut(validated.data.examples);
        if (validated.data.bookmarks.length) await database.bookmarks.bulkPut(validated.data.bookmarks);
        if (validated.data.searchHistory.length) await database.searchHistory.bulkPut(validated.data.searchHistory);
        if (validated.data.learningProgress.length) await database.learningProgress.bulkPut(validated.data.learningProgress);
        if (validated.data.flashcards.length) await database.flashcards.bulkPut(validated.data.flashcards);
        if (validated.data.graphLayouts.length) await database.graphLayouts.bulkPut(validated.data.graphLayouts);
        if (validated.data.userSettings.length) await database.userSettings.bulkPut(validated.data.userSettings);
      } else {
        // Merge mode: preserve existing items and add non-duplicate incoming records
        const [
          existingWords,
          existingSenses,
          existingRels,
          existingRoots,
          existingExamples,
          existingBookmarks,
          existingHistory,
          existingProgress,
          existingCards,
          existingLayouts,
        ] = await Promise.all([
          database.words.toCollection().primaryKeys(),
          database.senses.toCollection().primaryKeys(),
          database.relations.toCollection().primaryKeys(),
          database.roots.toCollection().primaryKeys(),
          database.examples.toCollection().primaryKeys(),
          database.bookmarks.toArray(),
          database.searchHistory.toCollection().primaryKeys(),
          database.learningProgress.toCollection().primaryKeys(),
          database.flashcards.toCollection().primaryKeys(),
          database.graphLayouts.toCollection().primaryKeys(),
        ]);

        const wordKeys = new Set(existingWords);
        const senseKeys = new Set(existingSenses);
        const relKeys = new Set(existingRels);
        const rootKeys = new Set(existingRoots);
        const exampleKeys = new Set(existingExamples);
        const bookmarkWordIds = new Set(existingBookmarks.map((b) => b.wordId));
        const historyKeys = new Set(existingHistory);
        const progressKeys = new Set(existingProgress);
        const cardKeys = new Set(existingCards);
        const layoutKeys = new Set(existingLayouts);

        const newWords = validated.data.words.filter((x) => !wordKeys.has(x.id));
        const newSenses = validated.data.senses.filter((x) => !senseKeys.has(x.id));
        const newRels = validated.data.relations.filter((x) => !relKeys.has(x.id));
        const newRoots = validated.data.roots.filter((x) => !rootKeys.has(x.id));
        const newExamples = validated.data.examples.filter((x) => !exampleKeys.has(x.id));
        const newBookmarks = validated.data.bookmarks.filter(
          (x) => !bookmarkWordIds.has(x.wordId),
        );
        const newHistory = validated.data.searchHistory.filter((x) => !historyKeys.has(x.id));
        const newProgress = validated.data.learningProgress.filter((x) => !progressKeys.has(x.wordId));
        const newCards = validated.data.flashcards.filter((x) => !cardKeys.has(x.id));
        const newLayouts = validated.data.graphLayouts.filter((x) => !layoutKeys.has(x.id));

        if (newWords.length) await database.words.bulkAdd(newWords);
        if (newSenses.length) await database.senses.bulkAdd(newSenses);
        if (newRels.length) await database.relations.bulkAdd(newRels);
        if (newRoots.length) await database.roots.bulkAdd(newRoots);
        if (newExamples.length) await database.examples.bulkAdd(newExamples);
        if (newBookmarks.length) await database.bookmarks.bulkAdd(newBookmarks);
        if (newHistory.length) await database.searchHistory.bulkAdd(newHistory);
        if (newProgress.length) await database.learningProgress.bulkAdd(newProgress);
        if (newCards.length) await database.flashcards.bulkAdd(newCards);
        if (newLayouts.length) await database.graphLayouts.bulkAdd(newLayouts);
      }
    });

    // 3. Post-restore integrity verification
    const postRestoreCounts = await getAllTableCounts(database);
    const verified =
      mode === 'replace'
        ? postRestoreCounts.words === validated.counts.words &&
          postRestoreCounts.relations === validated.counts.relations &&
          postRestoreCounts.bookmarks === validated.counts.bookmarks &&
          postRestoreCounts.flashcards === validated.counts.flashcards
        : postRestoreCounts.words >= safetySnapshot.counts.words &&
          postRestoreCounts.words >= validated.counts.words;

    return {
      success: true,
      mode,
      safetySnapshot,
      postRestoreCounts,
      verified,
    };
  } catch (err) {
    // Dexie automatically rolls back the failed transaction; database remains intact
    const postRestoreCounts = await getAllTableCounts(database);
    return {
      success: false,
      mode,
      safetySnapshot,
      postRestoreCounts,
      verified: false,
      error: err instanceof Error ? err.message : 'Restore transaction failed',
    };
  }
}

export function getBackupStatus(settings: {
  lastBackupAt: string | null;
  lastDataMutationAt: string | null;
  backupReminderDays: number;
}) {
  const { lastBackupAt, lastDataMutationAt, backupReminderDays } = settings;

  if (!lastBackupAt) {
    return {
      needsBackup: true,
      hasUnsavedChanges: true,
      reason: 'ยังไม่มีไฟล์ Backup ในเครื่อง — แนะนำให้สำรองข้อมูลไว้เป็นไฟล์ JSON',
      daysSinceBackup: null as number | null,
    };
  }

  const lastBackupMs = new Date(lastBackupAt).getTime();
  const daysSinceBackup = Math.floor((Date.now() - lastBackupMs) / (1000 * 60 * 60 * 24));
  const hasUnsavedChanges =
    lastDataMutationAt !== null &&
    new Date(lastDataMutationAt).getTime() > lastBackupMs;

  if (hasUnsavedChanges) {
    return {
      needsBackup: true,
      hasUnsavedChanges: true,
      reason: 'มีข้อมูลเปลี่ยนแปลงหลังจากการ Backup ล่าสุด',
      daysSinceBackup,
    };
  }

  if (daysSinceBackup >= backupReminderDays) {
    return {
      needsBackup: true,
      hasUnsavedChanges: false,
      reason: `ผ่านมานานกว่า ${backupReminderDays} วันนับจาก Backup ล่าสุด`,
      daysSinceBackup,
    };
  }

  return {
    needsBackup: false,
    hasUnsavedChanges: false,
    reason: 'ข้อมูลเป็นปัจจุบันตรงกับ Backup ล่าสุดแล้ว',
    daysSinceBackup,
  };
}
