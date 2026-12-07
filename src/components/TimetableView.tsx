import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
} from 'lucide-react';
import { formatLongDate, formatShortDate, formatTime, safeIsoString, stripHtml } from '../lib/formatters';
import { fetchWithOfflineCache } from '../lib/pronoteApi';
import type { ResourceItem, SessionState, TimetableBundle, TimetableClassItem } from '../types/pronote';

interface TimetableViewProps {
  session: SessionState;
  refreshSignal: number;
  onCacheStatus: (info: { fromCache: boolean; savedAt: string } | null) => void;
}

const DAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

export const TimetableView: React.FC<TimetableViewProps> = ({
  session,
  refreshSignal,
  onCacheStatus,
}) => {
  const isWeekendToday = (() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 || jsDay === 6;
  })();
  const defaultWeekNumber = isWeekendToday
    ? Math.min(55, Math.max(1, session.currentWeek || 1) + 1)
    : Math.max(1, session.currentWeek || 1);

  const [weekNumber, setWeekNumber] = useState(defaultWeekNumber);
  const [bundle, setBundle] = useState<TimetableBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 || jsDay === 6 ? 0 : Math.min(jsDay - 1, 4);
  });

  const [selectedLesson, setSelectedLesson] = useState<TimetableClassItem | null>(null);
  const [lessonResource, setLessonResource] = useState<ResourceItem | null>(null);
  const [loadingResource, setLoadingResource] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchWithOfflineCache<TimetableBundle>({
      endpoint: `/api/pronote/timetable?week=${weekNumber}`,
      cacheKey: `timetable:${session.activeResource.id}:w${weekNumber}`,
      cacheLabel: `Emploi du temps (Semaine ${weekNumber})`,
      cacheCategory: 'Emploi du temps',
      sessionToken: session.sessionToken,
      offlineMode: session.offlineMode,
      onCached: (c) => {
        if (!active) return;
        setBundle((prev) => prev ?? c.data);
        setLoading(false);
      },
    })
      .then((res) => {
        if (!active) return;
        setBundle(res.data);
        onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erreur lors du chargement de l’emploi du temps');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [weekNumber, session.activeResource.id, session.sessionToken, session.offlineMode, refreshSignal]);

  const weekStartDate = useMemo(() => {
    const parsed = session.instance?.firstMonday ? new Date(session.instance.firstMonday) : new Date();
    const firstMon = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    const d = new Date(firstMon);
    d.setDate(firstMon.getDate() + (weekNumber - 1) * 7);
    return d;
  }, [session.instance?.firstMonday, weekNumber]);

  const classesByDay = useMemo(() => {
    const days: TimetableClassItem[][] = [[], [], [], [], [], []];
    for (const cls of Array.isArray(bundle?.classes) ? bundle.classes : []) {
      if (!cls?.startDate) continue;
      const start = new Date(cls.startDate);
      if (Number.isNaN(start.getTime())) continue;
      const jsDay = start.getDay();
      if (jsDay >= 1 && jsDay <= 6) {
        days[jsDay - 1].push(cls);
      }
    }
    for (const list of days) {
      list.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
    }
    return days;
  }, [bundle]);

  const visibleDaysCount = classesByDay[5].length > 0 ? 6 : 5;
  const activeDayIdx = selectedDayIdx >= visibleDaysCount ? 0 : selectedDayIdx;

  const openLessonDetails = async (cls: TimetableClassItem) => {
    setSelectedLesson(cls);
    setLessonResource(null);
    if (!cls.lessonResourceID) return;
    setLoadingResource(true);
    try {
      const res = await fetchWithOfflineCache<ResourceItem>({
        endpoint: `/api/pronote/resource/${encodeURIComponent(cls.lessonResourceID)}`,
        cacheKey: `resource:${session.activeResource.id}:${cls.lessonResourceID}`,
        cacheLabel: `Contenu de cours (${cls.subject?.name || 'Cours'})`,
        cacheCategory: 'Cahier de textes',
        sessionToken: session.sessionToken,
        offlineMode: session.offlineMode,
      });
      setLessonResource(res.data);
    } catch {
      // Optional resource
    } finally {
      setLoadingResource(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Week Controls Header */}
      <div className="theme-surface theme-border rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Calendar className="h-5 w-5 theme-accent-text shrink-0" />
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold">
              Emploi du temps · Semaine {weekNumber}
            </h1>
            <p className="theme-muted text-xs">
              Du {formatShortDate(safeIsoString(weekStartDate))}
              {bundle?.frequency?.label ? ` · ${bundle.frequency.label}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWeekNumber((w) => Math.max(1, w - 1))}
            className="theme-surface-alt theme-border rounded-xl border min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80"
            aria-label="Semaine précédente"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekNumber(defaultWeekNumber)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[44px] whitespace-nowrap ${
              weekNumber === defaultWeekNumber
                ? 'theme-accent-bg theme-accent-border'
                : 'theme-surface-alt theme-border'
            }`}
          >
            {isWeekendToday ? 'Semaine proch.' : 'Cette semaine'}
          </button>
          <button
            type="button"
            onClick={() => setWeekNumber((w) => Math.min(55, w + 1))}
            className="theme-surface-alt theme-border rounded-xl border min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80"
            aria-label="Semaine suivante"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Mobile Day Scroller */}
      <div className={`lg:hidden grid gap-1.5 ${visibleDaysCount === 6 ? 'grid-cols-6' : 'grid-cols-5'}`}>
        {DAY_LABELS.slice(0, visibleDaysCount).map((label, idx) => {
          const d = new Date(weekStartDate);
          d.setDate(weekStartDate.getDate() + idx);
          const active = activeDayIdx === idx;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setSelectedDayIdx(idx)}
              className={`rounded-xl border py-2 px-1 text-center min-h-[52px] transition-colors ${
                active
                  ? 'theme-accent-bg theme-accent-border'
                  : 'theme-surface theme-border'
              }`}
            >
              <div className="text-[11px] font-medium opacity-80">{label}</div>
              <div className="font-mono-nums text-sm font-bold">{d.getDate()}</div>
            </button>
          );
        })}
      </div>

      {loading && !bundle ? (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="theme-surface theme-border rounded-2xl border h-96 animate-pulse" />
          ))}
        </div>
      ) : error && !bundle ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="mt-2 font-semibold">{error}</p>
        </div>
      ) : (
        <>
          {/* Mobile Single-Day List */}
          <div className="lg:hidden space-y-2.5">
            {classesByDay[activeDayIdx].length === 0 ? (
              <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
                Aucun cours prévu ce jour-là.
              </div>
            ) : (
              classesByDay[activeDayIdx].map((cls) => (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => openLessonDetails(cls)}
                  className={`theme-surface theme-border w-full text-left rounded-2xl border p-4 flex items-start gap-3.5 transition-transform active:scale-[0.99] ${
                    cls.canceled ? 'opacity-65' : ''
                  }`}
                >
                  <div className="font-mono-nums text-xs font-bold shrink-0 w-13 pt-0.5">
                    <div>{formatTime(cls.startDate)}</div>
                    <div className="theme-muted font-normal mt-0.5">{formatTime(cls.endDate)}</div>
                  </div>
                  <span
                    className="w-3 h-3 rounded-sm mt-1 shrink-0"
                    style={{ backgroundColor: cls.backgroundColor || 'var(--accent)' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-semibold text-sm truncate ${cls.canceled ? 'line-through' : ''}`}>
                        {cls.subject?.name || cls.title || 'Activité'}
                      </span>
                      {cls.test && (
                        <span className="text-xs font-bold text-amber-500 shrink-0">Devoir</span>
                      )}
                    </div>
                    <div className="theme-muted text-xs mt-1">
                      {cls.canceled ? (
                        <span className="text-red-500 font-semibold">{cls.status || 'Cours annulé'}</span>
                      ) : (
                        <>
                          {cls.classrooms?.length ? `Salle ${cls.classrooms.join(', ')}` : 'Salle non précisée'}
                          {cls.teacherNames?.length ? ` · ${cls.teacherNames.join(', ')}` : ''}
                        </>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Desktop 5/6 Column Pronote Schedule Grid */}
          <div
            className={`hidden lg:grid gap-3.5 ${
              visibleDaysCount === 6 ? 'grid-cols-6' : 'grid-cols-5'
            }`}
          >
            {DAY_LABELS.slice(0, visibleDaysCount).map((label, idx) => {
              const d = new Date(weekStartDate);
              d.setDate(weekStartDate.getDate() + idx);
              const dayClasses = classesByDay[idx];
              const isToday =
                d.toDateString() === new Date().toDateString();

              return (
                <div
                  key={label}
                  className={`theme-surface theme-border rounded-2xl border flex flex-col overflow-hidden ${
                    isToday ? 'theme-accent-border' : ''
                  }`}
                >
                  <div
                    className={`px-3.5 py-3 border-b theme-border flex items-center justify-between ${
                      isToday ? 'theme-accent-soft' : 'theme-surface-alt'
                    }`}
                  >
                    <span className="font-display font-bold text-sm">
                      {label} {d.getDate()}
                    </span>
                    <span className="theme-muted text-xs font-mono-nums">
                      {dayClasses.filter((c) => !c.canceled).length} cours
                    </span>
                  </div>
                  <div className="p-2.5 space-y-2 flex-1">
                    {dayClasses.length === 0 ? (
                      <div className="py-12 text-center theme-muted text-xs">Libre</div>
                    ) : (
                      dayClasses.map((cls) => (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => openLessonDetails(cls)}
                          className={`theme-surface-alt theme-border w-full text-left rounded-xl border p-2.5 transition-opacity hover:opacity-90 ${
                            cls.canceled ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono-nums theme-muted">
                            <span>
                              {formatTime(cls.startDate)} – {formatTime(cls.endDate)}
                            </span>
                            {cls.classrooms?.[0] && (
                              <span className="font-semibold truncate max-w-[70px]">
                                {cls.classrooms[0]}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-start gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-sm mt-1 shrink-0"
                              style={{ backgroundColor: cls.backgroundColor || 'var(--accent)' }}
                            />
                            <div className="min-w-0">
                              <div className={`text-xs font-bold leading-snug ${cls.canceled ? 'line-through' : ''}`}>
                                {cls.subject?.name || cls.title || 'Activité'}
                              </div>
                              {cls.canceled ? (
                                <div className="text-[11px] font-semibold text-red-500 mt-0.5">
                                  {cls.status || 'Cours annulé'}
                                </div>
                              ) : (
                                cls.teacherNames?.[0] && (
                                  <div className="theme-muted text-[11px] truncate mt-0.5">
                                    {cls.teacherNames[0]}
                                  </div>
                                )
                              )}
                              {cls.test && (
                                <div className="text-[11px] font-semibold text-amber-500 mt-0.5">
                                  Évaluation prévue
                                </div>
                              )}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Lesson Details & Resource Modal */}
      {selectedLesson && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs">
          <div className="theme-surface theme-border w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border p-6 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: selectedLesson.backgroundColor || 'var(--accent)' }}
                  />
                  <h3 className="font-display text-lg font-bold">
                    {selectedLesson.subject?.name || selectedLesson.title || 'Détails du cours'}
                  </h3>
                </div>
                <p className="theme-muted text-xs mt-1 font-mono-nums">
                  {formatLongDate(selectedLesson.startDate)} · {formatTime(selectedLesson.startDate)} –{' '}
                  {formatTime(selectedLesson.endDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLesson(null)}
                className="theme-surface-alt rounded-xl p-2 min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              {selectedLesson.canceled && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-600 dark:text-red-400 font-semibold">
                  {selectedLesson.status || 'Ce cours est annulé'}
                </div>
              )}

              <div className="theme-surface-alt theme-border rounded-xl border p-3.5 space-y-1.5 text-xs">
                {selectedLesson.teacherNames && selectedLesson.teacherNames.length > 0 && (
                  <div>
                    <span className="theme-muted">Professeur : </span>
                    <span className="font-semibold">{selectedLesson.teacherNames.join(', ')}</span>
                  </div>
                )}
                {selectedLesson.classrooms && selectedLesson.classrooms.length > 0 && (
                  <div>
                    <span className="theme-muted">Salle : </span>
                    <span className="font-semibold">{selectedLesson.classrooms.join(', ')}</span>
                  </div>
                )}
                {selectedLesson.groupNames && selectedLesson.groupNames.length > 0 && (
                  <div>
                    <span className="theme-muted">Groupe : </span>
                    <span className="font-semibold">{selectedLesson.groupNames.join(', ')}</span>
                  </div>
                )}
                {selectedLesson.notes && (
                  <div>
                    <span className="theme-muted">Mémo : </span>
                    <span>{selectedLesson.notes}</span>
                  </div>
                )}
              </div>

              {selectedLesson.lessonResourceID && (
                <div className="pt-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide theme-muted mb-2">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Contenu de la séance</span>
                  </div>
                  {loadingResource ? (
                    <div className="theme-surface-alt rounded-xl p-4 text-xs theme-muted">
                      Chargement du cahier de textes...
                    </div>
                  ) : lessonResource && (lessonResource.contents || []).length > 0 ? (
                    <div className="space-y-2">
                      {(lessonResource.contents || []).map((c) => (
                        <div key={c.id} className="theme-surface-alt theme-border rounded-xl border p-3.5 text-xs space-y-1.5">
                          {c.title && <div className="font-semibold text-sm">{c.title}</div>}
                          {c.description && <p className="theme-muted leading-relaxed">{stripHtml(c.description)}</p>}
                          {(c.files || []).length > 0 && (
                            <div className="pt-1 flex flex-wrap gap-2">
                              {(c.files || []).map((f) => (
                                <a
                                  key={f.id}
                                  href={f.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="theme-accent-text inline-flex items-center gap-1 font-semibold hover:underline"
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
                  ) : (
                    <p className="theme-muted text-xs">Aucun contenu rédigé pour cette séance.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
