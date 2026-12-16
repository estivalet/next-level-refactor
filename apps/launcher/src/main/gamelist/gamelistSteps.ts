import { AppErrorException, ERROR_CODES, type Settings } from '@nextlevel/shared';
import type { ScanService } from '../scan/ScanService.ts';

type ScanParts = Pick<ScanService, 'start' | 'whenIdle' | 'status'>;

/**
 * Scans one system without adding games (FR-LIB-11): present and missing only, like the
 * NextLevelOS import's scan. Rejects with INTERNAL when the scan didn't complete, or when the last
 * scan was another one (started meanwhile).
 */
export async function scanSystemOnly(scan: ScanParts, systemId: string): Promise<void> {
  const started = await scan.start([systemId], { addNew: false });
  const scanId = started.progress?.scanId;
  await scan.whenIdle();
  const last = scan.status().last;
  if (scanId === undefined || last?.scanId !== scanId || last.outcome !== 'completed') {
    throw new AppErrorException({
      code: 'INTERNAL',
      message: ERROR_CODES.INTERNAL,
      details: {
        reason: 'scanIncomplete',
        outcome: last?.scanId === scanId ? (last?.outcome ?? null) : 'otherScan',
      },
    });
  }
}

/** The settings with the system's "games come only from an imported gamelist" turned on. */
export function withGamelistOnly(settings: Settings, systemId: string): Settings {
  const current = settings.systems[systemId] ?? { enabled: false };
  return {
    ...settings,
    systems: { ...settings.systems, [systemId]: { ...current, gamelistOnly: true } },
  };
}
