import { ok, type GamelistImportApply, type GamelistImportPreview } from '@nextlevel/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setBridgeForTests } from '../../bridge.ts';
import { installFakeBridge, renderInShell } from '../../test-utils.tsx';
import { GamelistImportDialog } from './GamelistImportDialog.tsx';

afterEach(() => {
  setBridgeForTests(null);
});

const READY = {
  status: 'ready',
  token: 'token-1',
  file: 'gamelist.xml',
  entries: 4,
  merge: { matched: 2, changed: 1, added: 1, removed: 0, hidden: 0, shown: 0, total: 5 },
  replace: { matched: 2, changed: 2, added: 1, removed: 3, hidden: 106, shown: 1, total: 3 },
  skipped: [{ path: '../outside.zip', reason: 'outsideFolder' }],
  skippedTotal: 1,
} satisfies GamelistImportPreview;

function setup(preview: GamelistImportPreview = READY) {
  const picks: Array<{ systemId: string }> = [];
  const applies: GamelistImportApply[] = [];
  installFakeBridge({
    'library.gamelistImport.pick': (input) => {
      picks.push(input);
      return ok(preview);
    },
    'library.gamelistImport.apply': (input) => {
      applies.push(input);
      return ok({
        ...(input.mode === 'merge' ? READY.merge : READY.replace),
        backup: 'library-2026-12-15T09-00-00-000Z-gamelist.db',
      });
    },
  });
  const onClose = vi.fn();
  renderInShell(<GamelistImportDialog systemId="mame" systemName="MAME" onClose={onClose} />);
  return { picks, applies, onClose };
}

const importButton = () => screen.getByRole('button', { name: 'Import' });

describe('GamelistImportDialog (FR-LIB-11, US-C15)', () => {
  it('previews the file for the system, with Merge chosen, before anything is written', async () => {
    const { picks, applies } = setup();
    expect(importButton()).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));

    expect(picks).toEqual([{ systemId: 'mame' }]);
    expect(await screen.findByText('gamelist.xml · 4 games')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Merge/ })).toBeChecked();
    expect(screen.getByText('2 found in MAME')).toBeInTheDocument();
    expect(screen.getByText('1 changed')).toBeInTheDocument();
    expect(screen.getByText('1 added as missing')).toBeInTheDocument();
    expect(screen.getByText('MAME will show 5 games')).toBeInTheDocument();
    expect(screen.queryByText(/missing games? removed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/games? hidden \(/)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Replace removes/)).not.toBeInTheDocument();
    expect(screen.getByText('../outside.zip')).toBeInTheDocument();
    expect(screen.getByText('outside the system folder')).toBeInTheDocument();
    expect(applies).toEqual([]);
  });

  it('Replace shows what it removes, hides and shows again, and imports with that mode', async () => {
    const { applies } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));
    await userEvent.click(await screen.findByRole('radio', { name: /Replace/ }));

    expect(screen.getByText('3 missing games removed')).toBeInTheDocument();
    expect(screen.getByText('106 games hidden (not in the file)')).toBeInTheDocument();
    expect(screen.getByText('1 hidden game shown again')).toBeInTheDocument();
    expect(screen.getByText('MAME will show 3 games')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Games come only from this gamelist/ }),
    ).not.toBeChecked();
    expect(
      screen.getByText('Replace removes 3 missing games of MAME that the file doesn’t list.'),
    ).toBeInTheDocument();

    await userEvent.click(importButton());

    expect(applies).toEqual([{ token: 'token-1', mode: 'replace' }]);
    expect(
      await screen.findByText(
        'Imported into MAME: 2 changed, 1 added, 3 removed, 106 hidden. MAME shows 3 games. Backup: library-2026-12-15T09-00-00-000Z-gamelist.db',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Import' })).not.toBeInTheDocument();
  });

  it('Replace can make the gamelist the only source of the system’s games', async () => {
    const { applies } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));
    await userEvent.click(await screen.findByRole('radio', { name: /Replace/ }));
    await userEvent.click(
      screen.getByRole('checkbox', { name: /Games come only from this gamelist/ }),
    );
    await userEvent.click(importButton());

    expect(applies).toEqual([{ token: 'token-1', mode: 'replace', gamelistOnly: true }]);
  });

  it('says the system’s files are being checked while the preview is prepared', async () => {
    let answer: (value: ReturnType<typeof ok<GamelistImportPreview>>) => void = () => undefined;
    installFakeBridge({
      'library.gamelistImport.pick': () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    renderInShell(<GamelistImportDialog systemId="mame" systemName="MAME" onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));

    expect(await screen.findByText('Checking the files of MAME…')).toBeInTheDocument();
    answer(ok(READY));
    expect(await screen.findByText('gamelist.xml · 4 games')).toBeInTheDocument();
    expect(screen.queryByText('Checking the files of MAME…')).not.toBeInTheDocument();
  });

  it('a file that is not a gamelist is reported and cannot be imported', async () => {
    setup({ status: 'invalid', reason: 'notGamelist' });
    await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));
    expect(
      await screen.findByText('This file is not an EmulationStation gamelist.xml.'),
    ).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it('Cancel closes without importing', async () => {
    const { applies, onClose } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));
    await screen.findByText('gamelist.xml · 4 games');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(applies).toEqual([]);
  });
});
