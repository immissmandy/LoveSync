import { Calendar } from 'lucide-react';
import type { BootstrapDTO } from '@lovesync/shared';
import { useUiStore } from '../lib/store.js';

export function DateTimeCard({ data, at }: { data: BootstrapDTO; at: string }) {
  const language = useUiStore((state) => state.language);
  const moment = new Date(at);
  return (
    <div className="mt-2 space-y-2 rounded-2xl bg-[var(--lavender)] p-3 text-sm text-[var(--lavender-ink)]">
      {[data.me, data.partner].map(
        (person) =>
          person && (
            <div key={person.id} className="flex flex-wrap items-center justify-between gap-x-3">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-bold">
                <Calendar size={15} className="shrink-0" />
                <span className="truncate">{person.displayName}</span>
              </span>
              <time dateTime={at} className="tabular-nums">
                {moment.toLocaleString(language, {
                  timeZone: person.timezone || data.room.settings.timezone,
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </time>
            </div>
          ),
      )}
    </div>
  );
}
