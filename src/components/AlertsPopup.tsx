import React, { useEffect, useState } from 'react';
import { AlertTriangle, CalendarX, X } from 'lucide-react';
import { safeReadJson } from '../lib/pronoteApi';
import type { SessionState } from '../types/pronote';

interface CancellationAlert {
  id: string;
  subject: string;
  teachers: string[];
  start: string;
  end: string;
  room: string | null;
  kind: string;
  daysUntil: number;
}

interface EvaluationAlert {
  id: string;
  subject: string;
  date: string;
  daysUntil: number;
  source: string;
  text: string;
}

interface AlertsPayload {
  cancellations: CancellationAlert[];
  evaluations: EvaluationAlert[];
}

function when(days: number): string {
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  return `dans ${days} jours`;
}

function hhmm(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
}

function dayLabel(iso: string): string {
  const s = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const DISMISS_KEY = 'hmd_dismissed_alerts';

function loadDismissed(): string[] {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-200) : [];
  } catch {
    return [];
  }
}

export const AlertsPopup: React.FC<{ session: SessionState }> = ({ session }) => {
  const [alerts, setAlerts] = useState<AlertsPayload | null>(null);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>(loadDismissed);

  const dismiss = (id: string) => {
    const next = [...dismissed, id];
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next.slice(-200)));
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (session.offlineMode || !session.sessionToken) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/alerts', {
          headers: { Authorization: `Bearer ${session.sessionToken}` },
        });
        if (!res.ok) return;
        const data = await safeReadJson<AlertsPayload>(res);
        if (cancelled) return;
        const hidden = new Set(loadDismissed());
        const payload: AlertsPayload = {
          cancellations: Array.isArray(data.cancellations) ? data.cancellations : [],
          evaluations: (Array.isArray(data.evaluations) ? data.evaluations : []).filter(
            (e) => !hidden.has(e.id)
          ),
        };
        if (payload.cancellations.length || payload.evaluations.length) {
          setAlerts(payload);
          setOpen(true);
        }
      } catch {
        /* silencieux : les alertes sont un bonus */
      }
    })();
    return () => {
      cancelled = true;
    };
    // Une seule fois par ouverture de l'application
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.sessionToken]);

  if (!open || !alerts) return null;
  const evaluations = alerts.evaluations.filter((e) => !dismissed.includes(e.id));
  const cancellations = alerts.cancellations;
  if (!evaluations.length && !cancellations.length) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/60 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Alertes de la semaine"
    >
      <div className="theme-surface theme-border w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border shadow-xl">
        <div className="theme-border border-b px-5 py-4 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg">À savoir</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="theme-surface-alt rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {evaluations.length > 0 && (
            <section>
              <h3 className="flex items-center gap-2 text-sm font-bold mb-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Évaluations à venir
              </h3>
              <ul className="space-y-2">
                {evaluations.map((e) => (
                  <li key={e.id} className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5">
                    <div className="text-sm font-semibold">
                      Éval de {e.subject} {when(e.daysUntil)}
                    </div>
                    <div className="theme-muted text-xs mt-0.5">{dayLabel(e.date)}</div>
                    {e.text && <div className="theme-muted text-xs mt-1 line-clamp-2">« {e.text} »</div>}
                    <button
                      type="button"
                      onClick={() => dismiss(e.id)}
                      className="theme-muted mt-1.5 text-xs underline underline-offset-2 min-h-[28px]"
                    >
                      Ce n’est pas une éval
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {cancellations.length > 0 && (
            <section>
              <h3 className="flex items-center gap-2 text-sm font-bold mb-2">
                <CalendarX className="h-4 w-4 text-red-500" />
                Cours annulés ou prof absent
              </h3>
              <ul className="space-y-2">
                {cancellations.map((c) => (
                  <li key={c.id} className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5">
                    <div className="text-sm font-semibold">
                      {c.subject} {/annul/i.test(c.kind) ? 'annulé' : c.kind.toLowerCase()}
                    </div>
                    <div className="theme-muted text-xs mt-0.5">
                      {dayLabel(c.start)}, {hhmm(c.start)} à {hhmm(c.end)}
                      {c.room ? `, salle ${c.room}` : ''} ({when(c.daysUntil)})
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="px-5 pb-5">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="theme-accent-bg w-full rounded-xl px-4 py-3 text-sm font-semibold min-h-[44px]"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
