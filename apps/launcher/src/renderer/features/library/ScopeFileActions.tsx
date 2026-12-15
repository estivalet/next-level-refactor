import type { GameFacets, GameScope } from '@nextlevel/shared';
import { FileDown, FileUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExportDialog } from './ExportDialog.tsx';
import { GamelistImportDialog } from './GamelistImportDialog.tsx';
import type { LibraryView } from './useLibraryView.ts';

const BUTTON =
  'flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-white';

/**
 * The scope header's file actions: Export… for any scope (FR-LIB-11) and, for a system, Import
 * gamelist… (FR-LIB-11, US-C15). Their dialogs cover the Library window.
 */
export function ScopeFileActions(props: {
  scope: GameScope;
  /** The scope's name as shown. */
  scopeName: string;
  view: LibraryView;
  /** The scope's facets (tab counts); undefined while loading. */
  facets: GameFacets | undefined;
}) {
  const { scope, scopeName, view, facets } = props;
  const { t } = useTranslation();
  const [open, setOpen] = useState<'export' | 'import' | null>(null);
  const close = () => {
    setOpen(null);
  };
  return (
    <>
      {scope.kind === 'system' && (
        <button
          type="button"
          className={BUTTON}
          onClick={() => {
            setOpen('import');
          }}
        >
          <FileUp aria-hidden="true" className="h-3.5 w-3.5" />
          {t('library.gamelistImport.open')}
        </button>
      )}
      <button
        type="button"
        className={BUTTON}
        onClick={() => {
          setOpen('export');
        }}
      >
        <FileDown aria-hidden="true" className="h-3.5 w-3.5" />
        {t('library.export.open')}
      </button>
      {open === 'import' && scope.kind === 'system' && (
        <GamelistImportDialog systemId={scope.systemId} systemName={scopeName} onClose={close} />
      )}
      {open === 'export' && (
        <ExportDialog
          scope={scope}
          title={scopeName}
          view={{
            tab: view.tab,
            ...(scope.kind === 'system' ? { sort: view.sort } : {}),
            ...(view.narrow.filter === undefined ? {} : { filter: view.narrow.filter }),
            ...(view.narrow.genre === undefined ? {} : { genre: view.narrow.genre }),
            ...(view.narrow.essentials ? { essentials: true as const } : {}),
            ...(view.searchText === '' ? {} : { text: view.searchText }),
          }}
          counts={{
            every: facets ? facets.tabs.all + facets.tabs.hidden : null,
            shown: view.games.total,
          }}
          onClose={close}
        />
      )}
    </>
  );
}
