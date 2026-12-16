import { describe, expect, it } from 'vitest';
import { ipcContract } from '../ipc/contract.ts';
import {
  GamelistImportApplySchema,
  GamelistImportPickSchema,
  GamelistImportPreviewSchema,
  GamelistImportResultSchema,
} from './gamelistImport.ts';

const counts = { matched: 3, changed: 1, added: 0, removed: 0, hidden: 0, shown: 0, total: 3 };
const pair = { all: counts, onlyListed: { ...counts, hidden: 2, total: 1 } };
const ready = {
  status: 'ready',
  token: 'abc',
  file: 'gamelist.xml',
  entries: 3,
  counts: { merge: pair, replace: pair },
  gamelistOnly: false,
  skipped: [{ path: '../x.zip', reason: 'outsideFolder' }],
  skippedTotal: 1,
};

describe('gamelist import contract', () => {
  it('FR-LIB-11, US-C15: the pick names one system', () => {
    expect(GamelistImportPickSchema.safeParse({ systemId: 'mame' }).success).toBe(true);
    expect(GamelistImportPickSchema.safeParse({ systemId: '' }).success).toBe(false);
    expect(GamelistImportPickSchema.safeParse({}).success).toBe(false);
  });

  it('FR-LIB-11, US-C15: the preview counts each Details choice with all or only listed games', () => {
    expect(GamelistImportPreviewSchema.safeParse(ready).success).toBe(true);
    expect(GamelistImportPreviewSchema.safeParse({ status: 'cancelled' }).success).toBe(true);
    expect(
      GamelistImportPreviewSchema.safeParse({ status: 'invalid', reason: 'notGamelist' }).success,
    ).toBe(true);
    expect(
      GamelistImportPreviewSchema.safeParse({ ...ready, skipped: [{ path: null, reason: 'x' }] })
        .success,
    ).toBe(false);
    expect(
      GamelistImportPreviewSchema.safeParse({ ...ready, counts: { merge: pair } }).success,
    ).toBe(false);
    expect(
      GamelistImportPreviewSchema.safeParse({
        ...ready,
        counts: { merge: { all: counts }, replace: pair },
      }).success,
    ).toBe(false);
  });

  it('FR-LIB-11, US-C15: the preview says whether the system takes its games only from gamelists', () => {
    const { gamelistOnly: _omitted, ...withoutSetting } = ready;
    expect(_omitted).toBe(false);
    expect(GamelistImportPreviewSchema.safeParse(withoutSetting).success).toBe(false);
  });

  it('FR-LIB-11, US-C15: apply takes the token and both choices, and returns the counts', () => {
    const apply = { token: 'abc', details: 'merge', onlyListed: true };
    expect(GamelistImportApplySchema.safeParse(apply).success).toBe(true);
    expect(GamelistImportApplySchema.safeParse({ ...apply, details: 'wipe' }).success).toBe(false);
    expect(GamelistImportApplySchema.safeParse({ token: 'abc', details: 'merge' }).success).toBe(
      false,
    );
    expect(GamelistImportApplySchema.safeParse({ ...apply, systemId: 'x' }).success).toBe(false);
    expect(
      GamelistImportResultSchema.safeParse({ ...counts, backup: 'library-x-gamelist.db' }).success,
    ).toBe(true);
  });

  it('FR-LIB-11, US-C15: only an import of listed games can make the system gamelist-only', () => {
    const apply = { token: 'abc', details: 'merge', gamelistOnly: true };
    expect(GamelistImportApplySchema.safeParse({ ...apply, onlyListed: true }).success).toBe(true);
    expect(GamelistImportApplySchema.safeParse({ ...apply, onlyListed: false }).success).toBe(
      false,
    );
    expect(
      GamelistImportApplySchema.safeParse({ ...apply, onlyListed: true, gamelistOnly: 'yes' })
        .success,
    ).toBe(false);
  });

  it('FR-LIB-11: the IPC contract has the gamelist import channels', () => {
    expect(ipcContract['library.gamelistImport.pick'].input).toBe(GamelistImportPickSchema);
    expect(ipcContract['library.gamelistImport.apply'].input).toBe(GamelistImportApplySchema);
  });
});
