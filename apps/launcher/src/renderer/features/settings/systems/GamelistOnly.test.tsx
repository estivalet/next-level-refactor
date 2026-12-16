import { defaultSettings, ok, type Settings } from '@nextlevel/shared';
import { systemCatalog } from '@nextlevel/system-catalog';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setBridgeForTests } from '../../../bridge.ts';
import { installFakeBridge, renderInShell } from '../../../test-utils.tsx';
import { SystemsSection } from './SystemsSection.tsx';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(480);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640);
});
afterEach(() => {
  setBridgeForTests(null);
  vi.restoreAllMocks();
});

const LOCATIONS: Settings['storage']['locations'] = [
  { id: '0192b2a0-0000-7000-8000-000000000001', name: 'D', path: 'D:\\Roms', priority: 1 },
  { id: '0192b2a0-0000-7000-8000-000000000002', name: 'E', path: 'E:\\More', priority: 2 },
];

function setup(options: { systems?: Settings['systems'] } = {}) {
  const base = defaultSettings();
  const settings: Settings = {
    ...base,
    storage: { ...base.storage, locations: LOCATIONS },
    systems: options.systems ?? {},
  };
  const bridge = installFakeBridge({
    'systems.catalog': () => ok([...systemCatalog()]),
    'settings.get': () => ok({ kind: 'ok' as const, snapshot: { settings, revision: 0 } }),
    'settings.save': (input) => ok({ settings: input.settings, revision: 1 }),
  });
  renderInShell(<SystemsSection />);
  const saved = () =>
    (
      bridge.calls.find((c) => c.channel === 'settings.save')?.input as
        { settings: Settings } | undefined
    )?.settings.systems;
  return { saved };
}

async function openSwitch(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole('searchbox', { name: 'Search systems' }), 'switch');
  await user.click(screen.getByRole('button', { name: 'Edit Nintendo Switch' }));
  return within(screen.getByRole('region', { name: 'Nintendo Switch' }));
}

const ONLY = /Games come only from an imported gamelist/;

describe('Games come only from an imported gamelist (FR-LIB-11, US-C15)', () => {
  it('FR-LIB-11: off by default; turning it on saves it for that system', async () => {
    const user = userEvent.setup();
    const { saved } = setup();
    const editor = await openSwitch(user);
    expect(editor.getByRole('checkbox', { name: ONLY })).not.toBeChecked();

    await user.click(editor.getByRole('checkbox', { name: ONLY }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(saved()).toEqual({ 'nintendo-switch': { enabled: false, gamelistOnly: true } });
  });

  it('FR-LIB-11: turning it off removes the option, so scans add games again', async () => {
    const user = userEvent.setup();
    const { saved } = setup({
      systems: { 'nintendo-switch': { enabled: true, gamelistOnly: true } },
    });
    const editor = await openSwitch(user);
    expect(editor.getByRole('checkbox', { name: ONLY })).toBeChecked();

    await user.click(editor.getByRole('checkbox', { name: ONLY }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(saved()).toEqual({ 'nintendo-switch': { enabled: true } });
  });
});
