import { useId } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Games come only from an imported gamelist (FR-LIB-11, US-C15): scans add no games to the
 * system, so files a gamelist doesn't list (BIOS and device files of an arcade set) stay out.
 * Off means the option is absent, like the system's other options.
 */
export function GamelistOnlyField({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation();
  const help = useId();
  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2 text-xs text-slate-200">
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={help}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        {t('settings.systems.gamelistOnly.label')}
      </label>
      <p id={help} className="text-[11px] text-slate-400">
        {t('settings.systems.gamelistOnly.help')}
      </p>
    </div>
  );
}
