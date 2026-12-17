import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WordExpansionDB, ensureUserSettings } from '../db/database';
import { seedInitialDatabaseIfEmpty } from '../data/curatedSeed';
import {
  createBackupPayload,
  executeRestore,
  getBackupStatus,
  parseAndValidateBackupJson,
} from '../services/backupService';
import {
  createFlashcardFromWord,
  toggleBookmark,
} from '../services/learningService';

describe('Backup & Restore Service (IndexedDB Integrity)', () => {
  let testDb: WordExpansionDB;

  beforeEach(async () => {
    testDb = new WordExpansionDB(`BackupTestDB-${Date.now()}-${Math.random()}`);
    await seedInitialDatabaseIfEmpty(testDb);
    await ensureUserSettings(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('exports full IndexedDB payload with valid schemaVersion, counts, and checksum', async () => {
    await toggleBookmark('value', 'core word', testDb);
    await createFlashcardFromWord('value', testDb);

    const backup = await createBackupPayload(testDb);
    expect(backup.appName).toBe('WordExpansion');
    expect(backup.schemaVersion).toBe(1);
    expect(backup.counts.words).toBeGreaterThanOrEqual(20);
    expect(backup.counts.bookmarks).toBe(1);
    expect(backup.counts.flashcards).toBe(1);
    expect(backup.checksum).toMatch(/^[0-9a-f]{16}$/);
  });

  it('restores cleanly onto an empty database (Replace mode) and verifies integrity', async () => {
    await toggleBookmark('value', 'important', testDb);
    await createFlashcardFromWord('valuable', testDb);
    const exported = await createBackupPayload(testDb);

    const emptyDb = new WordExpansionDB(`EmptyRestoreDB-${Date.now()}-${Math.random()}`);
    try {
      const preview = await parseAndValidateBackupJson(JSON.stringify(exported), emptyDb);
      expect(preview.valid).toBe(true);
      expect(preview.incomingCounts?.words).toBe(exported.counts.words);

      const result = await executeRestore(preview.backup!, 'replace', emptyDb);
      expect(result.success).toBe(true);
      expect(result.verified).toBe(true);
      expect(result.postRestoreCounts.words).toBe(exported.counts.words);
      expect(result.postRestoreCounts.bookmarks).toBe(1);
      expect(result.postRestoreCounts.flashcards).toBe(1);
    } finally {
      await emptyDb.delete();
    }
  });

  it('merges backup into existing database without creating duplicates', async () => {
    const exported = await createBackupPayload(testDb);

    // Add a new personal word & bookmark to target DB before merging
    const now = new Date().toISOString();
    await testDb.words.put({
      id: 'resilient',
      word: 'resilient',
      ipa: '/rɪˈzɪl.jənt/',
      pronunciation: null,
      audioUrl: null,
      wordOrigin: null,
      root: null,
      prefixes: [],
      suffixes: [],
      cefrLevel: 'C1',
      usageNotes: 'local only',
      sources: [{ name: 'Personal Note (User)', reliability: 'user', fetchedAt: now }],
      reliability: 'user',
      createdAt: now,
      updatedAt: now,
    });
    await toggleBookmark('resilient', 'new word', testDb);

    const beforeCount = await testDb.words.count();
    const result = await executeRestore(exported, 'merge', testDb);

    expect(result.success).toBe(true);
    expect(result.verified).toBe(true);
    // Should preserve "resilient" and NOT duplicate existing words
    expect(result.postRestoreCounts.words).toBe(beforeCount);
    const stillExists = await testDb.words.get('resilient');
    expect(stillExists?.word).toBe('resilient');
  });

  it('rejects corrupted JSON, wrong schemaVersion, and tampered checksum without touching DB', async () => {
    const beforeWords = await testDb.words.count();

    // 1. Broken JSON syntax
    const badSyntax = await parseAndValidateBackupJson('{not valid json', testDb);
    expect(badSyntax.valid).toBe(false);
    expect(badSyntax.errors.length).toBeGreaterThan(0);

    // 2. Tampered data with original checksum
    const validBackup = await createBackupPayload(testDb);
    const tampered = structuredClone(validBackup);
    tampered.data.words[0].word = 'HACKED';
    const badChecksum = await parseAndValidateBackupJson(JSON.stringify(tampered), testDb);
    expect(badChecksum.valid).toBe(false);
    expect(badChecksum.errors[0]).toContain('Checksum');

    // 3. Unsupported future schema version
    const futureSchema = { ...validBackup, schemaVersion: 99 };
    const badVersion = await parseAndValidateBackupJson(JSON.stringify(futureSchema), testDb);
    expect(badVersion.valid).toBe(false);

    // Ensure DB was completely untouched
    expect(await testDb.words.count()).toBe(beforeWords);
  });

  it('accurately detects unsaved mutations after last backup', () => {
    const neverBackedUp = getBackupStatus({
      lastBackupAt: null,
      lastDataMutationAt: null,
      backupReminderDays: 7,
    });
    expect(neverBackedUp.needsBackup).toBe(true);

    const freshBackup = getBackupStatus({
      lastBackupAt: '2026-12-17T10:00:00.000Z',
      lastDataMutationAt: '2026-12-17T09:00:00.000Z',
      backupReminderDays: 7,
    });
    expect(freshBackup.needsBackup).toBe(false);

    const mutatedAfterBackup = getBackupStatus({
      lastBackupAt: '2026-12-17T10:00:00.000Z',
      lastDataMutationAt: '2026-12-17T10:05:00.000Z',
      backupReminderDays: 7,
    });
    expect(mutatedAfterBackup.needsBackup).toBe(true);
    expect(mutatedAfterBackup.hasUnsavedChanges).toBe(true);
  });
});
