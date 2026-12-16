import { describe, expect, it } from 'vitest';
import { ipcContract } from '../ipc/contract.ts';
import {
  GamelistImportApplySchema,
  GamelistImportPickSchema,
  GamelistImportPreviewSchema,
  GamelistImportResultSchema,
} from './gamelistImport.ts';

const counts = { matched: 3, changed: 1, added: 0, removed: 0, hidden: 0, shown: 0, total: 3 };

describe('gamelist import contract', () => {
  it('FR-LIB-11, US-C15: the pick names one system', () => {
    expect(GamelistImportPickSchema.safeParse({ systemId: 'mame' }).success).toBe(true);
    expect(GamelistImportPickSchema.safeParse({ systemId: '' }).success).toBe(false);
    expect(GamelistImportPickSchema.safeParse({}).success).toBe(false);
  });

  it('FR-LIB-11, US-C15: the preview has counts for Merge and Replace and the skipped entries', () => {
    const ready = {
      status: 'ready',
      token: 'abc',
      file: 'gamelist.xml',
      entries: 3,
      merge: counts,
      replace: { ...counts, removed: 2 },
      skipped: [{ path: '../x.zip', reason: 'outsideFolder' }],
      skippedTotal: 1,
    };
    expect(GamelistImportPreviewSchema.safeParse(ready).success).toBe(true);
    expect(GamelistImportPreviewSchema.safeParse({ status: 'cancelled' }).success).toBe(true);
    expect(
      GamelistImportPreviewSchema.safeParse({ status: 'invalid', reason: 'notGamelist' }).success,
    ).toBe(true);
    expect(
      GamelistImportPreviewSchema.safeParse({ ...ready, skipped: [{ path: null, reason: 'x' }] })
        .success,
    ).toBe(false);
  });

  it('FR-LIB-11, US-C15: apply takes the preview token and a mode, and returns the counts', () => {
    expect(GamelistImportApplySchema.safeParse({ token: 'abc', mode: 'replace' }).success).toBe(
      true,
    );
    expect(GamelistImportApplySchema.safeParse({ token: 'abc', mode: 'wipe' }).success).toBe(false);
    expect(
      GamelistImportApplySchema.safeParse({ token: 'abc', mode: 'merge', systemId: 'x' }).success,
    ).toBe(false);
    expect(
      GamelistImportResultSchema.safeParse({ ...counts, backup: 'library-x-gamelist.db' }).success,
    ).toBe(true);
  });

  it('FR-LIB-11, US-C15: Replace counts the games it hides and shows again, and the system’s total', () => {
    const withoutHidden: Partial<typeof counts> = { ...counts };
    delete withoutHidden.hidden;
    expect(
      GamelistImportPreviewSchema.safeParse({
        status: 'ready',
        token: 'abc',
        file: 'gamelist.xml',
        entries: 3,
        merge: withoutHidden,
        replace: counts,
        skipped: [],
        skippedTotal: 0,
      }).success,
    ).toBe(false);
  });

  it('FR-LIB-11, US-C15: apply can make the system take its games only from gamelists', () => {
    expect(
      GamelistImportApplySchema.safeParse({ token: 'abc', mode: 'replace', gamelistOnly: true })
        .success,
    ).toBe(true);
    expect(
      GamelistImportApplySchema.safeParse({ token: 'abc', mode: 'replace', gamelistOnly: 'yes' })
        .success,
    ).toBe(false);
  });

  it('FR-LIB-11: the IPC contract has the gamelist import channels', () => {
    expect(ipcContract['library.gamelistImport.pick'].input).toBe(GamelistImportPickSchema);
    expect(ipcContract['library.gamelistImport.apply'].input).toBe(GamelistImportApplySchema);
  });
});
