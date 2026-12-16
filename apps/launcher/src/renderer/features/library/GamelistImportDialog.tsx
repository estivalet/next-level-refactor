import type { GamelistImportCounts, GamelistImportMode } from '@nextlevel/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBridge } from '../../bridge.ts';
import { errorMessageKey, unwrap } from '../settings/settingsApi.ts';
import { Modal, PRIMARY_BUTTON, SECONDARY_BUTTON } from './Modal.tsx';

export interface GamelistImportDialogProps {
  systemId: string;
  /** The system's name as shown. */
  systemName: string;
  onClose: () => void;
}

const LEGEND = 'mb-1.5 text-[10px] font-medium tracking-wider text-slate-500 uppercase';
const OPTION = 'flex items-start gap-2 rounded px-1 py-1 text-xs text-slate-300';

/**
 * Import an EmulationStation gamelist.xml into one system (FR-LIB-11, US-C15): choose the file,
 * main checks the system's files, then choose how details are written (Merge or Replace) and
 * whether the system shows only the games the file lists, see what that does, and Import. Main
 * keeps the file; nothing is written until Import, and main backs up the library first. Showing
 * only the listed games can also make the gamelist the system's only source of games.
 */
export function GamelistImportDialog({ systemId, systemName, onClose }: GamelistImportDialogProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<GamelistImportMode>('merge');
  // null: as the system's setting says (only the listed games when it takes them only from gamelists).
  const [onlyChoice, setOnlyChoice] = useState<boolean | null>(null);
  const [gamelistOnly, setGamelistOnly] = useState(false);
  const picking = useMutation({
    mutationFn: async () =>
      unwrap(await getBridge().invoke('library.gamelistImport.pick', { systemId })),
  });
  const preview = picking.data?.status === 'ready' ? picking.data : null;
  const onlyListed = onlyChoice ?? preview?.gamelistOnly ?? false;
  const applying = useMutation({
    mutationFn: async (token: string) =>
      unwrap(
        await getBridge().invoke('library.gamelistImport.apply', {
          token,
          details: mode,
          onlyListed,
          // Offered with only the listed games, when the system's setting is still off.
          ...(onlyListed && gamelistOnly && preview?.gamelistOnly === false
            ? { gamelistOnly: true }
            : {}),
        }),
      ),
  });
  const counts: GamelistImportCounts | null = preview
    ? preview.counts[mode][onlyListed ? 'onlyListed' : 'all']
    : null;
  const done = applying.data ?? null;
  const error = picking.error ?? applying.error;

  return (
    <Modal
      title={t('library.gamelistImport.title', { name: systemName })}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>
            {done ? t('library.gamelistImport.done') : t('library.gamelistImport.cancel')}
          </button>
          {!done && (
            <button
              type="button"
              className={PRIMARY_BUTTON}
              disabled={!preview || applying.isPending}
              onClick={() => {
                if (preview) applying.mutate(preview.token);
              }}
            >
              {t('library.gamelistImport.import')}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-xs text-slate-300">
        <p className="text-slate-400">{t('library.gamelistImport.intro', { name: systemName })}</p>
        {!done && (
          <button
            type="button"
            className={SECONDARY_BUTTON}
            disabled={picking.isPending || applying.isPending}
            onClick={() => {
              applying.reset();
              setOnlyChoice(null);
              setGamelistOnly(false);
              picking.mutate();
            }}
          >
            {t('library.gamelistImport.choose')}
          </button>
        )}
        {picking.isPending && (
          <p role="status" className="text-slate-400">
            {t('library.gamelistImport.checking', { name: systemName })}
          </p>
        )}
        {picking.data?.status === 'invalid' && (
          <p className="text-red-400">
            {t(`library.gamelistImport.invalid.${picking.data.reason}`)}
          </p>
        )}
        {preview && counts && !done && (
          <>
            <p className="font-medium text-white">
              {t('library.gamelistImport.file', { file: preview.file, count: preview.entries })}
            </p>
            <fieldset>
              <legend className={LEGEND}>{t('library.gamelistImport.details')}</legend>
              {(['merge', 'replace'] as const).map((option) => (
                <label key={option} className={OPTION}>
                  <input
                    type="radio"
                    name="gamelist-mode"
                    checked={mode === option}
                    onChange={() => {
                      setMode(option);
                    }}
                  />
                  <span>{t(`library.gamelistImport.${option}`)}</span>
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend className={LEGEND}>{t('library.gamelistImport.games')}</legend>
              <label className={OPTION}>
                <input
                  type="checkbox"
                  checked={onlyListed}
                  onChange={(event) => {
                    setOnlyChoice(event.target.checked);
                  }}
                />
                <span>{t('library.gamelistImport.onlyListed')}</span>
              </label>
              {onlyListed &&
                (preview.gamelistOnly ? (
                  <p className="px-1 text-[11px] text-slate-400">
                    {t('library.gamelistImport.gamelistOnlyOn', { name: systemName })}
                  </p>
                ) : (
                  <label className={`${OPTION} ml-5`}>
                    <input
                      type="checkbox"
                      checked={gamelistOnly}
                      onChange={(event) => {
                        setGamelistOnly(event.target.checked);
                      }}
                    />
                    <span>{t('library.gamelistImport.gamelistOnly', { name: systemName })}</span>
                  </label>
                ))}
            </fieldset>
            <ul className="space-y-0.5">
              <li>
                {t('library.gamelistImport.matched', { count: counts.matched, name: systemName })}
              </li>
              <li>{t('library.gamelistImport.changed', { count: counts.changed })}</li>
              <li>{t('library.gamelistImport.added', { count: counts.added })}</li>
              {counts.removed > 0 && (
                <li>{t('library.gamelistImport.removed', { count: counts.removed })}</li>
              )}
              {counts.hidden > 0 && (
                <li>{t('library.gamelistImport.hidden', { count: counts.hidden })}</li>
              )}
              {counts.shown > 0 && (
                <li>{t('library.gamelistImport.shown', { count: counts.shown })}</li>
              )}
            </ul>
            <p className="font-medium text-white">
              {t('library.gamelistImport.total', { count: counts.total, name: systemName })}
            </p>
            {counts.removed > 0 && (
              <p className="rounded border border-amber-400/30 bg-amber-400/10 px-2 py-1.5 text-amber-200">
                {t('library.gamelistImport.removeWarning', {
                  count: counts.removed,
                  name: systemName,
                })}
              </p>
            )}
            {preview.skippedTotal > 0 && (
              <div>
                <p className={LEGEND}>
                  {t('library.gamelistImport.skipped', { count: preview.skippedTotal })}
                </p>
                <ul className="max-h-32 space-y-0.5 overflow-auto text-[11px] text-slate-400">
                  {preview.skipped.map((entry, index) => (
                    <li key={`${entry.path}-${String(index)}`} className="flex gap-2">
                      <span className="truncate font-mono">{entry.path}</span>
                      <span>{t(`library.gamelistImport.reason.${entry.reason}`)}</span>
                    </li>
                  ))}
                  {preview.skippedTotal > preview.skipped.length && (
                    <li>
                      {t('library.gamelistImport.skippedMore', {
                        count: preview.skippedTotal - preview.skipped.length,
                      })}
                    </li>
                  )}
                </ul>
              </div>
            )}
            <p className="text-[11px] text-slate-500">{t('library.gamelistImport.keeps')}</p>
          </>
        )}
        <div aria-live="polite">
          {done && (
            <p className="text-emerald-400">
              {t('library.gamelistImport.imported', {
                ...done,
                name: systemName,
                count: done.total,
              })}
            </p>
          )}
          {error && <p className="text-red-400">{t(errorMessageKey(error))}</p>}
        </div>
      </div>
    </Modal>
  );
}
