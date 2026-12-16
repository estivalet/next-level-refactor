import { describe, expect, it, vi } from 'vitest';
import { defaultSettings, SettingsSchema } from '@nextlevel/shared';
import { scanSystemOnly, withGamelistOnly } from './gamelistSteps.ts';

type Last = { scanId: string; outcome: string } | null;

function fakeScan(startedId: string | undefined, last: Last) {
  const scan = {
    start: vi.fn(() =>
      Promise.resolve({ progress: startedId === undefined ? null : { scanId: startedId } }),
    ),
    whenIdle: vi.fn(() => Promise.resolve()),
    status: vi.fn(() => ({ running: false, progress: null, last })),
  };
  // Only the fields scanSystemOnly reads.
  return scan as typeof scan & Parameters<typeof scanSystemOnly>[0];
}

describe('scanSystemOnly (FR-LIB-11, US-C15)', () => {
  it('FR-LIB-11: scans that system only, adding no games, and waits for it', async () => {
    const scan = fakeScan('s1', { scanId: 's1', outcome: 'completed' });
    await scanSystemOnly(scan, 'mame');
    expect(scan.start).toHaveBeenCalledWith(['mame'], { addNew: false });
    expect(scan.whenIdle).toHaveBeenCalled();
  });

  it.each([
    ['cancelled', 's1', { scanId: 's1', outcome: 'cancelled' }],
    ['another scan', 's1', { scanId: 's2', outcome: 'completed' }],
    ['not started', undefined, null],
  ])('FR-LIB-11: rejects when the scan was %s', async (_name, startedId, last) => {
    await expect(scanSystemOnly(fakeScan(startedId, last), 'mame')).rejects.toMatchObject({
      error: { code: 'INTERNAL' },
    });
  });
});

describe('withGamelistOnly (FR-LIB-11, US-C15)', () => {
  it('FR-LIB-11: turns the setting on for that system and keeps its other options', () => {
    const settings = SettingsSchema.parse({
      ...defaultSettings(),
      systems: { mame: { enabled: true, folderName: 'arcade' }, nes: {} },
    });
    const next = withGamelistOnly(settings, 'mame');
    expect(next.systems.mame).toMatchObject({
      gamelistOnly: true,
      enabled: true,
      folderName: 'arcade',
    });
    expect(next.systems.nes?.gamelistOnly).toBeUndefined();
  });

  it('FR-LIB-11: works for a system with no settings yet', () => {
    const next = withGamelistOnly(defaultSettings(), 'mame');
    expect(SettingsSchema.parse(next).systems.mame?.gamelistOnly).toBe(true);
  });
});
