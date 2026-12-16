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

// Each choice has its own numbers, so a test sees which ones the dialog shows.
const ALL = { matched: 2, changed: 1, added: 1, removed: 0, hidden: 0, shown: 0, total: 5 };
const ONLY = { ...ALL, removed: 3, hidden: 106, shown: 1, total: 3 };
const READY = {
  status: 'ready',
  token: 'token-1',
  file: 'gamelist.xml',
  entries: 4,
  counts: {
    merge: { all: ALL, onlyListed: ONLY },
    replace: { all: { ...ALL, changed: 2 }, onlyListed: { ...ONLY, changed: 2 } },
  },
  gamelistOnly: false,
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
      const pair = READY.counts[input.details];
      return ok({
        ...(input.onlyListed ? pair.onlyListed : pair.all),
        backup: 'library-2026-12-15T09-00-00-000Z-gamelist.db',
      });
    },
  });
  const onClose = vi.fn();
  renderInShell(<GamelistImportDialog systemId="mame" systemName="MAME" onClose={onClose} />);
  return { picks, applies, onClose };
}

const importButton = () => screen.getByRole('button', { name: 'Import' });
const onlyListed = () => screen.getByRole('checkbox', { name: /Show only the games in this file/ });
const gamelistOnly = /Games come only from this gamelist/;

async function choose() {
  await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));
  await screen.findByText('gamelist.xml · 4 games');
}

describe('GamelistImportDialog (FR-LIB-11, US-C15)', () => {
  it('previews the file with Merge and every game, before anything is written', async () => {
    const { picks, applies } = setup();
    expect(importButton()).toBeDisabled();
    await choose();

    expect(picks).toEqual([{ systemId: 'mame' }]);
    expect(screen.getByRole('radio', { name: /Merge/ })).toBeChecked();
    expect(onlyListed()).not.toBeChecked();
    expect(screen.getByText('2 found in MAME')).toBeInTheDocument();
    expect(screen.getByText('1 changed')).toBeInTheDocument();
    expect(screen.getByText('1 added as missing')).toBeInTheDocument();
    expect(screen.getByText('MAME will show 5 games')).toBeInTheDocument();
    expect(screen.queryByText(/missing games? removed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/games? hidden \(/)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: gamelistOnly })).not.toBeInTheDocument();
    expect(screen.getByText('../outside.zip')).toBeInTheDocument();
    expect(screen.getByText('outside the system folder')).toBeInTheDocument();
    expect(applies).toEqual([]);
  });

  it('Merge with only the listed games keeps the others’ details and hides unlisted games', async () => {
    const { applies } = setup();
    await choose();
    await userEvent.click(onlyListed());

    expect(screen.getByText('3 missing games removed')).toBeInTheDocument();
    expect(screen.getByText('106 games hidden (not in the file)')).toBeInTheDocument();
    expect(screen.getByText('1 hidden game shown again')).toBeInTheDocument();
    expect(screen.getByText('MAME will show 3 games')).toBeInTheDocument();
    expect(
      screen.getByText('This removes 3 missing games of MAME that the file doesn’t list.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: gamelistOnly })).not.toBeChecked();

    await userEvent.click(importButton());

    expect(applies).toEqual([{ token: 'token-1', details: 'merge', onlyListed: true }]);
    expect(
      await screen.findByText(
        'Imported into MAME: 1 changed, 1 added, 3 removed, 106 hidden. MAME shows 3 games. Backup: library-2026-12-15T09-00-00-000Z-gamelist.db',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Import' })).not.toBeInTheDocument();
  });

  it('Replace for every game changes details only', async () => {
    const { applies } = setup();
    await choose();
    await userEvent.click(screen.getByRole('radio', { name: /Replace/ }));

    expect(screen.getByText('2 changed')).toBeInTheDocument();
    expect(screen.queryByText(/games? hidden \(/)).not.toBeInTheDocument();
    await userEvent.click(importButton());
    expect(applies).toEqual([{ token: 'token-1', details: 'replace', onlyListed: false }]);
  });

  it('showing only listed games can make the gamelist the system’s only source of games', async () => {
    const { applies } = setup();
    await choose();
    await userEvent.click(onlyListed());
    await userEvent.click(screen.getByRole('checkbox', { name: gamelistOnly }));
    await userEvent.click(importButton());

    expect(applies).toEqual([
      { token: 'token-1', details: 'merge', onlyListed: true, gamelistOnly: true },
    ]);
  });

  it('a system that takes its games only from gamelists starts with only the listed games', async () => {
    const { applies } = setup({ ...READY, gamelistOnly: true });
    await choose();

    expect(onlyListed()).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: gamelistOnly })).not.toBeInTheDocument();
    expect(
      screen.getByText('MAME already takes its games only from imported gamelists.'),
    ).toBeInTheDocument();
    await userEvent.click(importButton());
    expect(applies).toEqual([{ token: 'token-1', details: 'merge', onlyListed: true }]);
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
    await choose();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(applies).toEqual([]);
  });
});
