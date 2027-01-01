import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { ThemePreference } from '../../types';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, resolved, setPreference, toggle } = useTheme();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] transition-colors hover:bg-[var(--soft)]"
        title={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`}
        aria-label="Toggle theme"
      >
        {resolved === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[var(--navy)]" />}
      </button>
    );
  }

  const options: { key: ThemePreference; label: string; icon: typeof Sun }[] = [
    { key: 'light', label: 'Light', icon: Sun },
    { key: 'dark', label: 'Dark', icon: Moon },
    { key: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div
      className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5"
      role="group"
      aria-label="Theme mode"
    >
      {options.map(({ key, label, icon: Icon }) => {
        const active = preference === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => setPreference(key)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[0.76rem] font-semibold transition-all ${
              active
                ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
