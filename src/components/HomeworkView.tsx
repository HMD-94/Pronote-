import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
} from 'lucide-react';
import { formatLongDate, formatShortDate, stripHtml } from '../lib/formatters';
import { fetchWithOfflineCache, postPronoteAction } from '../lib/pronoteApi';
import type { AssignmentItem, ResourceItem, SessionState } from '../types/pronote';

interface HomeworkViewProps {
  session: SessionState;
  refreshSignal: number;
  onCacheStatus: (info: { fromCache: boolean; savedAt: string } | null) => void;
}

export const HomeworkView: React.FC<HomeworkViewProps> = ({
  session,
  refreshSignal,
  onCacheStatus,
}) => {
  const [subTab, setSubTab] = useState<'taf' | 'contenus'>('taf');
  const [weekNumber, setWeekNumber] = useState(Math.max(1, session.currentWeek || 1));
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'todo'>('all');
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    if (subTab === 'taf') {
      fetchWithOfflineCache<{ weekNumber: number; items: AssignmentItem[] }>({
        endpoint: `/api/pronote/assignments?week=${weekNumber}&extend=${weekNumber + 1}`,
        cacheKey: `assignments:${session.activeResource.id}:w${weekNumber}`,
        cacheLabel: `Travail à faire (Semaine ${weekNumber})`,
        cacheCategory: 'Cahier de textes',
        sessionToken: session.sessionToken,
        offlineMode: session.offlineMode,
        onCached: (c) => {
          if (!active) return;
          setAssignments(c.data.items || []);
          setLoading(false);
        },
      })
        .then((res) => {
          if (!active) return;
          setAssignments(res.data.items || []);
          onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Erreur de chargement');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      fetchWithOfflineCache<{ weekNumber: number; items: ResourceItem[] }>({
        endpoint: `/api/pronote/resources?week=${weekNumber}`,
        cacheKey: `resources:${session.activeResource.id}:w${weekNumber}`,
        cacheLabel: `Contenu des cours (Semaine ${weekNumber})`,
        cacheCategory: 'Cahier de textes',
        sessionToken: session.sessionToken,
        offlineMode: session.offlineMode,
      })
        .then((res) => {
          if (!active) return;
          setResources(res.data.items || []);
          onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Erreur de chargement');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [subTab, weekNumber, session.activeResource.id, session.sessionToken, session.offlineMode, refreshSignal]);

  const toggleDone = async (item: AssignmentItem) => {
    const nextDone = !item.done;
    setAssignments((prev) => prev.map((a) => (a.id === item.id ? { ...a, done: nextDone } : a)));
    if (session.offlineMode || !session.sessionToken) return;
    try {
      await postPronoteAction(`/api/pronote/assignments/${encodeURIComponent(item.id)}/toggle`, session.sessionToken, {
        done: nextDone,
      });
    } catch {
      setAssignments((prev) => prev.map((a) => (a.id === item.id ? { ...a, done: !nextDone } : a)));
    }
  };

  const groupedAssignments = useMemo(() => {
    const localKey = (iso: string) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return 'sans-date';
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const todayKey = localKey(new Date().toISOString());
    const filtered = assignments.filter(
      (a) =>
        Boolean(a) &&
        (filterMode === 'todo' ? !a.done : true) &&
        (showPast || localKey(a.deadline || '') >= todayKey)
    );
    const map = new Map<string, AssignmentItem[]>();
    for (const item of filtered) {
      const dayKey = localKey(item.deadline || '');
      if (!map.has(dayKey)) map.set(dayKey, []);
      map.get(dayKey)!.push(item);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [assignments, filterMode, showPast]);

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="theme-surface theme-border rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BookOpen className="h-5 w-5 theme-accent-text shrink-0" />
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold">Cahier de textes</h1>
            <p className="theme-muted text-xs">Semaine {weekNumber} · Devoirs et contenus de cours</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="theme-surface-alt theme-border grid grid-cols-2 gap-1 rounded-xl border p-1">
            <button
              type="button"
              onClick={() => setSubTab('taf')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap ${
                subTab === 'taf' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              Travail à faire
            </button>
            <button
              type="button"
              onClick={() => setSubTab('contenus')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap ${
                subTab === 'contenus' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              Contenu des cours
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWeekNumber((w) => Math.max(1, w - 1))}
              className="theme-surface-alt theme-border rounded-xl border min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Semaine précédente"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekNumber((w) => Math.min(55, w + 1))}
              className="theme-surface-alt theme-border rounded-xl border min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Semaine suivante"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {subTab === 'taf' && (
        <div className="flex items-center justify-between gap-3">
          <div className="theme-surface theme-border inline-flex rounded-xl border p-1 gap-1">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] ${
                filterMode === 'all' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              Tous ({assignments.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('todo')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] ${
                filterMode === 'todo' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              À faire ({assignments.filter((a) => !a.done).length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            className="theme-muted text-xs font-semibold underline underline-offset-2 min-h-[36px]"
          >
            {showPast ? 'Masquer les jours passés' : 'Voir les jours passés'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="theme-surface theme-border rounded-2xl border h-32 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="mt-2 font-semibold">{error}</p>
        </div>
      ) : subTab === 'taf' ? (
        groupedAssignments.length === 0 ? (
          <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
            Aucun travail à faire sur ces semaines.
          </div>
        ) : (
          <div className="space-y-5">
            {groupedAssignments.map(([dayKey, items]) => (
              <section key={dayKey} className="space-y-2.5">
                <h2 className="font-display text-sm font-bold capitalize px-1">
                  Pour le {formatLongDate(items[0].deadline)}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {items.map((hw) => (
                    <div
                      key={hw.id}
                      className="theme-surface theme-border rounded-2xl border p-4 flex items-start gap-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => toggleDone(hw)}
                        className={`mt-0.5 h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          hw.done ? 'theme-accent-bg theme-accent-border' : 'theme-surface-alt theme-border'
                        }`}
                        aria-label={hw.done ? 'Marquer non fait' : 'Marquer fait'}
                      >
                        {hw.done && <Check className="h-4 w-4" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: hw.backgroundColor || 'var(--accent)' }}
                            />
                            <span className="font-bold text-sm truncate">{hw.subject?.name || 'Matière'}</span>
                          </div>
                          <span className="theme-muted text-xs shrink-0">
                            {hw.done ? 'Fait' : hw.length ? `${hw.length} min` : 'À faire'}
                          </span>
                        </div>
                        <p className={`text-sm mt-2 leading-relaxed ${hw.done ? 'line-through theme-muted' : ''}`}>
                          {stripHtml(hw.description)}
                        </p>
                        {(hw.attachments || []).length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-3">
                            {(hw.attachments || []).map((att) => (
                              <a
                                key={att.id}
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>{att.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : resources.length === 0 ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
          Aucun contenu de cours saisi pour la semaine {weekNumber}.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {resources.map((res) => (
            <div key={res.id} className="theme-surface theme-border rounded-2xl border p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: res.backgroundColor || 'var(--accent)' }}
                  />
                  <h3 className="font-bold text-sm truncate">{res.subject?.name || 'Matière'}</h3>
                </div>
                <span className="theme-muted text-xs font-mono-nums shrink-0">
                  {formatShortDate(res.startDate)}
                </span>
              </div>
              {(res.teachers || []).length > 0 && (
                <div className="theme-muted text-xs">{res.teachers.join(', ')}</div>
              )}
              {(res.contents || []).map((c) => (
                <div key={c.id} className="theme-surface-alt theme-border rounded-xl border p-3 space-y-1">
                  {c.title && (
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 theme-accent-text shrink-0" />
                      <span>{c.title}</span>
                    </div>
                  )}
                  {c.description && <p className="text-xs theme-muted leading-relaxed">{stripHtml(c.description)}</p>}
                  {(c.files || []).length > 0 && (
                    <div className="pt-1 flex flex-wrap gap-2">
                      {(c.files || []).map((f) => (
                        <a
                          key={f.id}
                          href={f.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{f.name}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
