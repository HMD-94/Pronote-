import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  Loader2,
  Newspaper,
  Utensils,
} from 'lucide-react';
import {
  formatGradeValue,
  formatShortDate,
  formatTime,
  isSameDay,
  safeIsoString,
  stripHtml,
} from '../lib/formatters';
import { fetchWithOfflineCache, postPronoteAction } from '../lib/pronoteApi';
import type {
  AppSection,
  AssignmentItem,
  DashboardBundle,
  SessionState,
  TimetableBundle,
  TimetableClassItem,
} from '../types/pronote';

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function isWeekendDate(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}

function computeWeekNumberForDate(d: Date, firstMondayIso?: string, fallbackWeek = 1): number {
  if (!firstMondayIso) return Math.max(1, fallbackWeek);
  const firstMon = new Date(firstMondayIso);
  if (Number.isNaN(firstMon.getTime())) return Math.max(1, fallbackWeek);
  const diffDays = Math.floor(
    (startOfLocalDay(d).getTime() - startOfLocalDay(firstMon).getTime()) / 86400000
  );
  return Math.max(1, Math.min(60, Math.floor(diffDays / 7) + 1));
}

function pickDefaultScheduleDay(allClasses: TimetableClassItem[], now = new Date()): Date {
  const today = startOfLocalDay(now);
  const todayHasClasses = allClasses.some((c) => isSameDay(new Date(c.startDate), today));
  if (todayHasClasses) {
    return today;
  }

  if (isWeekendDate(today)) {
    const nextWeekdayClass = allClasses
      .filter((c) => {
        const d = new Date(c.startDate);
        return !Number.isNaN(d.getTime()) && startOfLocalDay(d) > today && !isWeekendDate(d);
      })
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())[0];

    if (nextWeekdayClass) {
      return startOfLocalDay(new Date(nextWeekdayClass.startDate));
    }
    const nextMonday = new Date(today);
    nextMonday.setDate(today.getDate() + (today.getDay() === 6 ? 2 : 1));
    return nextMonday;
  }

  return today;
}

function stepSchoolDay(from: Date, delta: -1 | 1, allClasses: TimetableClassItem[]): Date {
  const next = startOfLocalDay(from);
  next.setDate(next.getDate() + delta);
  for (let i = 0; i < 3; i++) {
    if (!isWeekendDate(next)) break;
    const hasWeekendClass = allClasses.some((c) => isSameDay(new Date(c.startDate), next));
    if (hasWeekendClass) break;
    next.setDate(next.getDate() + delta);
  }
  return next;
}

interface DashboardViewProps {
  session: SessionState;
  onNavigate: (section: AppSection) => void;
  refreshSignal: number;
  onCacheStatus: (info: { fromCache: boolean; savedAt: string } | null) => void;
  onAskAssistant?: (prompt: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onAskAssistant,
  session,
  onNavigate,
  refreshSignal,
  onCacheStatus,
}) => {
  const [data, setData] = useState<DashboardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date>(() => pickDefaultScheduleDay([]));
  const [extraTimetables, setExtraTimetables] = useState<Record<number, TimetableBundle>>({});
  const [loadingDayWeek, setLoadingDayWeek] = useState<number | null>(null);
  const userChangedDayRef = useRef(false);

  useEffect(() => {
    userChangedDayRef.current = false;
    setExtraTimetables({});
  }, [session.activeResource.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchWithOfflineCache<DashboardBundle>({
      endpoint: `/api/pronote/dashboard?week=${session.currentWeek}`,
      cacheKey: `dashboard:${session.activeResource.id}`,
      cacheLabel: 'Page d’accueil',
      cacheCategory: 'Accueil',
      sessionToken: session.sessionToken,
      offlineMode: session.offlineMode,
      onCached: (c) => {
        if (!active) return;
        setData((prev) => prev ?? c.data);
        setLoading(false);
      },
    })
      .then((res) => {
        if (!active) return;
        setData(res.data);
        if (!userChangedDayRef.current) {
          const initialClasses = [
            ...(Array.isArray(res.data?.timetable?.classes) ? res.data.timetable!.classes : []),
            ...(Array.isArray(res.data?.nextTimetable?.classes) ? res.data.nextTimetable!.classes : []),
          ].filter((c) => Boolean(c && c.startDate));
          setSelectedDay(pickDefaultScheduleDay(initialClasses));
        }
        onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erreur de chargement');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session.activeResource.id, session.currentWeek, session.sessionToken, session.offlineMode, refreshSignal]);

  const timetablesByWeek = useMemo(() => {
    const map: Record<number, TimetableBundle> = { ...extraTimetables };
    if (data?.timetable?.weekNumber) {
      map[data.timetable.weekNumber] = data.timetable;
    }
    if (data?.nextTimetable?.weekNumber) {
      map[data.nextTimetable.weekNumber] = data.nextTimetable;
    }
    return map;
  }, [data?.timetable, data?.nextTimetable, extraTimetables]);

  const allClasses = useMemo(() => {
    const seen = new Set<string>();
    const combined: TimetableClassItem[] = [];
    for (const bundle of Object.values(timetablesByWeek)) {
      for (const cls of Array.isArray(bundle?.classes) ? bundle.classes : []) {
        if (!cls || !cls.startDate) continue;
        const key = `${cls.id}:${cls.startDate}`;
        if (seen.has(key)) continue;
        seen.add(key);
        combined.push(cls);
      }
    }
    return combined.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  }, [timetablesByWeek]);

  const selectedWeekNumber = useMemo(
    () => computeWeekNumberForDate(selectedDay, session.instance?.firstMonday, session.currentWeek),
    [selectedDay, session.instance?.firstMonday, session.currentWeek]
  );

  useEffect(() => {
    if (!data) return;
    if (timetablesByWeek[selectedWeekNumber]) return;
    let active = true;
    setLoadingDayWeek(selectedWeekNumber);
    fetchWithOfflineCache<TimetableBundle>({
      endpoint: `/api/pronote/timetable?week=${selectedWeekNumber}`,
      cacheKey: `timetable:${session.activeResource.id}:w${selectedWeekNumber}`,
      cacheLabel: `Emploi du temps (Semaine ${selectedWeekNumber})`,
      cacheCategory: 'Emploi du temps',
      sessionToken: session.sessionToken,
      offlineMode: session.offlineMode,
    })
      .then((res) => {
        if (!active || !res.data) return;
        setExtraTimetables((prev) => ({ ...prev, [selectedWeekNumber]: res.data }));
      })
      .catch(() => {
        // Optional week lookup; keep graceful empty state if unavailable
      })
      .finally(() => {
        if (active) setLoadingDayWeek((cur) => (cur === selectedWeekNumber ? null : cur));
      });
    return () => {
      active = false;
    };
  }, [
    data,
    selectedWeekNumber,
    timetablesByWeek,
    session.activeResource.id,
    session.sessionToken,
    session.offlineMode,
  ]);

  const handleShiftDay = (delta: -1 | 1) => {
    userChangedDayRef.current = true;
    setSelectedDay((prev) => stepSchoolDay(prev, delta, allClasses));
  };

  const toggleAssignment = async (item: AssignmentItem) => {
    if (!data) return;
    const nextDone = !item.done;
    setData({
      ...data,
      assignments: data.assignments.map((a) => (a.id === item.id ? { ...a, done: nextDone } : a)),
    });
    if (session.offlineMode || !session.sessionToken) return;
    try {
      await postPronoteAction(`/api/pronote/assignments/${encodeURIComponent(item.id)}/toggle`, session.sessionToken, {
        done: nextDone,
      });
    } catch {
      setData((prev) =>
        prev
          ? {
              ...prev,
              assignments: prev.assignments.map((a) => (a.id === item.id ? { ...a, done: !nextDone } : a)),
            }
          : prev
      );
    }
  };

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="theme-surface theme-border rounded-2xl border p-5 h-64 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
        <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
        <h2 className="mt-3 font-display text-lg font-bold">Données indisponibles</h2>
        <p className="theme-muted mt-1 text-sm">{error}</p>
      </div>
    );
  }

  const now = new Date();
  const isTodaySelected = isSameDay(selectedDay, now);
  const displayClasses = allClasses.filter((c) => isSameDay(new Date(c.startDate), selectedDay));
  const selectedWeekBundle = timetablesByWeek[selectedWeekNumber];

  const upcomingAssignments = (Array.isArray(data?.assignments) ? data.assignments : [])
    .filter((a) => Boolean(a && a.id))
    // Plus de devoirs dont l'échéance est déjà passée : on garde aujourd'hui et la suite
    .filter((a) => new Date(a.deadline || 0).getTime() >= startOfLocalDay(now).getTime())
    .slice()
    .sort((a, b) => new Date(a.deadline || 0).getTime() - new Date(b.deadline || 0).getTime())
    .slice(0, 5);

  const latestGrades = (Array.isArray(data?.grades?.grades) ? data.grades.grades : [])
    .filter((g) => Boolean(g && g.id))
    .slice()
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .slice(0, 5);

  const absencesCount = data?.notebook?.absences?.length ?? 0;
  const delaysCount = data?.notebook?.delays?.length ?? 0;
  const unreadNews = (Array.isArray(data?.news?.items) ? data.news.items : []).slice(0, 4);
  const menuDays = Array.isArray(data?.menus?.days) ? data.menus.days : [];
  const todayMenu = menuDays.find((d) => d?.date && isSameDay(new Date(d.date), now)) || menuDays[0];

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Stats */}
      <div className="theme-surface theme-border rounded-2xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
            Bonjour, {session.activeResource?.name || session.user?.name || 'Élève'}
          </h1>
          <p className="theme-muted mt-1 text-sm">
            {session.activeResource?.establishmentName || ''}
            {session.activeResource?.className ? ` · Classe ${session.activeResource.className}` : ''}
            {(selectedWeekBundle?.frequency?.label || data?.timetable?.frequency?.label)
              ? ` · ${selectedWeekBundle?.frequency?.label || data?.timetable?.frequency?.label}`
              : ''}
          </p>
        </div>

        {data?.grades?.overallAverage && (
          <div className="theme-surface-alt theme-border rounded-xl border px-4 py-3 flex items-center gap-4 shrink-0">
            <div>
              <div className="theme-muted text-xs font-medium">Moyenne générale</div>
              <div className="font-mono-nums text-xl font-bold theme-accent-text">
                {formatGradeValue(data.grades.overallAverage)} <span className="text-xs theme-muted font-normal">/ 20</span>
              </div>
            </div>
            {data.grades.classAverage && (
              <div className="border-l theme-border pl-4">
                <div className="theme-muted text-xs font-medium">Classe</div>
                <div className="font-mono-nums text-base font-semibold">
                  {formatGradeValue(data.grades.classAverage)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* À retenir : calculé localement à partir de l'emploi du temps et des devoirs */}
      {(() => {
        const clsName = (c: TimetableClassItem) => c.subject?.name || c.title || 'Cours';
        const hhmm = (iso: string) =>
          new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const todays = allClasses
          .filter((c) => isSameDay(new Date(c.startDate), now) && !c.canceled)
          .sort((x, y) => new Date(x.startDate).getTime() - new Date(y.startDate).getTime());
        const current = todays.find((c) => new Date(c.startDate) <= now && new Date(c.endDate) > now);
        const upcoming = todays.find((c) => new Date(c.startDate) > now);
        let nextLine = 'Plus de cours aujourd’hui';
        let nextSub = '';
        if (current) {
          nextLine = `${clsName(current)} en cours`;
          nextSub = `jusqu’à ${hhmm(current.endDate)}${current.classrooms?.[0] ? `, salle ${current.classrooms[0]}` : ''}`;
        } else if (upcoming) {
          const mins = Math.round((new Date(upcoming.startDate).getTime() - now.getTime()) / 60000);
          nextLine = `${clsName(upcoming)} à ${hhmm(upcoming.startDate)}`;
          nextSub = `${mins < 60 ? `dans ${mins} min` : `dans ${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')}`}${upcoming.classrooms?.[0] ? `, salle ${upcoming.classrooms[0]}` : ''}`;
        }

        const weekEnd = new Date(startOfLocalDay(now));
        weekEnd.setDate(weekEnd.getDate() + ((7 - weekEnd.getDay()) % 7) + 1);
        const problems = allClasses
          .filter(
            (c) =>
              new Date(c.endDate) > now &&
              new Date(c.startDate) < weekEnd &&
              (c.canceled || /absent|annul/i.test(c.status || ''))
          )
          .sort((x, y) => new Date(x.startDate).getTime() - new Date(y.startDate).getTime());

        const soon = new Date(startOfLocalDay(now));
        soon.setDate(soon.getDate() + 3);
        const dueSoon = (data?.assignments || []).filter(
          (a) => !a.done && new Date(a.deadline) >= startOfLocalDay(now) && new Date(a.deadline) < soon
        );

        return (
          <div className="theme-surface theme-border rounded-2xl border grid grid-cols-1 md:grid-cols-[1fr_1fr_1fr_auto] divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
            <div className="px-4 sm:px-5 py-3.5">
              <div className="theme-muted text-xs font-medium">Maintenant</div>
              <div className="font-semibold text-sm mt-0.5">{nextLine}</div>
              {nextSub && <div className="theme-muted text-xs mt-0.5">{nextSub}</div>}
            </div>
            <div className="px-4 sm:px-5 py-3.5">
              <div className="theme-muted text-xs font-medium">Cours annulés ou profs absents</div>
              {problems.length === 0 ? (
                <div className="font-semibold text-sm mt-0.5">Aucun d’ici dimanche</div>
              ) : (
                <div className="mt-0.5 text-sm space-y-0.5">
                  {problems.slice(0, 3).map((c) => (
                    <div key={c.id} className="font-semibold truncate">
                      {clsName(c)}{' '}
                      <span className="theme-muted font-normal">
                        {new Date(c.startDate).toLocaleDateString('fr-FR', { weekday: 'short' })} {hhmm(c.startDate)}
                      </span>
                    </div>
                  ))}
                  {problems.length > 3 && <div className="theme-muted text-xs">+ {problems.length - 3} autres</div>}
                </div>
              )}
            </div>
            <div className="px-4 sm:px-5 py-3.5">
              <div className="theme-muted text-xs font-medium">À rendre sous 3 jours</div>
              <div className="font-semibold text-sm mt-0.5">
                {dueSoon.length === 0
                  ? 'Rien de prévu'
                  : `${dueSoon.length} devoir${dueSoon.length > 1 ? 's' : ''} à faire`}
              </div>
              {dueSoon[0] && (
                <div className="theme-muted text-xs mt-0.5 truncate">
                  {dueSoon[0].subject?.name || 'Devoir'}, pour le {formatShortDate(safeIsoString(new Date(dueSoon[0].deadline)))}
                </div>
              )}
            </div>
            {onAskAssistant && (
              <div className="px-4 sm:px-5 py-3.5 flex items-center">
                <button
                  type="button"
                  onClick={() =>
                    onAskAssistant(
                      'Fais-moi un point rapide : mes cours de demain, les profs absents cette semaine et les devoirs que je dois rendre en premier.'
                    )
                  }
                  className="hmd-gold rounded-xl px-3.5 py-2.5 text-sm font-bold w-full md:w-auto min-h-[44px]"
                >
                  Faire le point avec HMD
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Authentic Pronote Multi-Widget Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* Widget 1: Emploi du temps */}
        <section className="theme-surface theme-border rounded-2xl border flex flex-col">
          <div className="theme-border border-b px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Calendar className="h-4 w-4 theme-accent-text shrink-0 mr-0.5" />
              <button
                type="button"
                onClick={() => handleShiftDay(-1)}
                className="theme-surface-alt theme-border rounded-lg border h-7 w-7 flex items-center justify-center shrink-0 hover:opacity-80"
                aria-label="Jour précédent"
                title="Jour précédent"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <h2 className="font-display font-bold text-sm sm:text-base truncate px-0.5">
                {isTodaySelected ? 'Cours du jour' : `Cours du ${formatShortDate(safeIsoString(selectedDay))}`}
              </h2>
              <button
                type="button"
                onClick={() => handleShiftDay(1)}
                className="theme-surface-alt theme-border rounded-lg border h-7 w-7 flex items-center justify-center shrink-0 hover:opacity-80"
                aria-label="Jour suivant"
                title="Jour suivant"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('emploi-du-temps')}
              className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Voir</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="p-4 flex-1 space-y-2.5">
            {loadingDayWeek === selectedWeekNumber && displayClasses.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 theme-muted text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Chargement des cours…</span>
              </div>
            ) : displayClasses.length === 0 ? (
              <p className="theme-muted text-sm py-8 text-center">Aucun cours prévu sur cette journée.</p>
            ) : (
              displayClasses.map((cls) => (
                <div
                  key={cls.id}
                  className={`theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5 flex items-start gap-3 ${
                    cls.canceled ? 'opacity-60' : ''
                  }`}
                >
                  <div className="font-mono-nums text-xs font-semibold shrink-0 w-12 pt-0.5">
                    <div>{formatTime(cls.startDate)}</div>
                    <div className="theme-muted font-normal">{formatTime(cls.endDate)}</div>
                  </div>
                  <span
                    className="w-2.5 h-2.5 rounded-sm mt-1.5 shrink-0"
                    style={{ backgroundColor: cls.backgroundColor || 'var(--accent)' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-semibold truncate ${cls.canceled ? 'line-through' : ''}`}>
                      {cls.subject?.name || cls.title || 'Activité'}
                    </div>
                    <div className="theme-muted text-xs mt-0.5 truncate">
                      {cls.canceled ? (
                        <span className="text-red-500 font-semibold">{cls.status || 'Cours annulé'}</span>
                      ) : (
                        <>
                          {cls.classrooms?.[0] ? `Salle ${cls.classrooms[0]}` : 'Salle non précisée'}
                          {cls.teacherNames?.[0] ? ` · ${cls.teacherNames[0]}` : ''}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Widget 2: Travail à faire */}
        <section className="theme-surface theme-border rounded-2xl border flex flex-col">
          <div className="theme-border border-b px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-4 w-4 theme-accent-text shrink-0" />
              <h2 className="font-display font-bold text-base">Travail à faire</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cahier-de-textes')}
              className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline whitespace-nowrap"
            >
              <span>Tout voir</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="p-4 flex-1 space-y-2.5">
            {upcomingAssignments.length === 0 ? (
              <p className="theme-muted text-sm py-8 text-center">Aucun devoir à venir.</p>
            ) : (
              upcomingAssignments.map((hw) => (
                <div
                  key={hw.id}
                  className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5 flex items-start gap-3"
                >
                  <button
                    type="button"
                    onClick={() => toggleAssignment(hw)}
                    aria-label={hw.done ? 'Marquer comme non fait' : 'Marquer comme fait'}
                    className={`mt-0.5 h-6 w-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      hw.done
                        ? 'theme-accent-bg theme-accent-border'
                        : 'theme-surface theme-border'
                    }`}
                  >
                    {hw.done && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate" style={{ color: hw.backgroundColor || 'var(--accent)' }}>
                        {hw.subject?.name || 'Matière'}
                      </span>
                      <span className="theme-muted text-xs font-mono-nums shrink-0">
                        {formatShortDate(hw.deadline)}
                      </span>
                    </div>
                    <p className={`text-xs mt-1 line-clamp-2 ${hw.done ? 'line-through theme-muted' : ''}`}>
                      {stripHtml(hw.description)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Widget 3: Dernières notes */}
        <section className="theme-surface theme-border rounded-2xl border flex flex-col">
          <div className="theme-border border-b px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <GraduationCap className="h-4 w-4 theme-accent-text shrink-0" />
              <h2 className="font-display font-bold text-base">Dernières notes</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notes')}
              className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline whitespace-nowrap"
            >
              <span>Relevé</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="p-4 flex-1 space-y-2.5">
            {latestGrades.length === 0 ? (
              <p className="theme-muted text-sm py-8 text-center">Aucune note enregistrée sur cette période.</p>
            ) : (
              latestGrades.map((g) => (
                <div
                  key={g.id}
                  className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{g.subject?.name || 'Matière'}</div>
                    <div className="theme-muted text-xs mt-0.5 truncate">
                      {formatShortDate(g.date)}
                      {g.comment ? ` · ${g.comment}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-nums text-base font-bold theme-accent-text">
                      {formatGradeValue(g.value)}
                      <span className="text-xs theme-muted font-normal">/{formatGradeValue(g.outOf)}</span>
                    </div>
                    {g.average && (
                      <div className="theme-muted text-[11px] font-mono-nums">
                        Cl. {formatGradeValue(g.average)}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Widget 4: Vie scolaire */}
        <section className="theme-surface theme-border rounded-2xl border flex flex-col">
          <div className="theme-border border-b px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 theme-accent-text shrink-0" />
              <h2 className="font-display font-bold text-base">Vie scolaire</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vie-scolaire')}
              className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline whitespace-nowrap"
            >
              <span>Détails</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="theme-surface-alt theme-border rounded-xl border p-3.5">
                <div className="theme-muted text-xs">Absences</div>
                <div className="font-mono-nums text-2xl font-bold mt-1">{absencesCount}</div>
              </div>
              <div className="theme-surface-alt theme-border rounded-xl border p-3.5">
                <div className="theme-muted text-xs">Retards</div>
                <div className="font-mono-nums text-2xl font-bold mt-1">{delaysCount}</div>
              </div>
            </div>
            <p className="theme-muted text-xs">
              {absencesCount === 0 && delaysCount === 0
                ? 'Aucune absence ni retard signalé sur la période en cours.'
                : 'Consultez la rubrique Vie scolaire pour voir les justificatifs et motifs.'}
            </p>
          </div>
        </section>

        {/* Widget 5: Informations & Sondages */}
        <section className="theme-surface theme-border rounded-2xl border flex flex-col">
          <div className="theme-border border-b px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Newspaper className="h-4 w-4 theme-accent-text shrink-0" />
              <h2 className="font-display font-bold text-base">Informations &amp; Sondages</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('informations')}
              className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline whitespace-nowrap"
            >
              <span>Tout lire</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="p-4 flex-1 space-y-2.5">
            {unreadNews.length === 0 ? (
              <p className="theme-muted text-sm py-8 text-center">Aucune actualité de l’établissement.</p>
            ) : (
              unreadNews.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('informations')}
                  className="theme-surface-alt theme-border w-full text-left rounded-xl border px-3.5 py-2.5 hover:opacity-90"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">
                      {item.title || item.category?.name || 'Information'}
                    </span>
                    {!item.read && (
                      <span className="theme-accent-text text-[11px] font-bold shrink-0">Nouveau</span>
                    )}
                  </div>
                  <div className="theme-muted text-xs mt-0.5 truncate">
                    {item.author || 'Établissement'}
                    {item.creationDate ? ` · ${formatShortDate(item.creationDate)}` : ''}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Widget 6: Menu de la cantine */}
        <section className="theme-surface theme-border rounded-2xl border flex flex-col">
          <div className="theme-border border-b px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Utensils className="h-4 w-4 theme-accent-text shrink-0" />
              <h2 className="font-display font-bold text-base">Menu de la cantine</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cantine')}
              className="theme-accent-text text-xs font-semibold inline-flex items-center gap-1 hover:underline whitespace-nowrap"
            >
              <span>Semaine</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="p-4 flex-1">
            {!todayMenu?.lunch ? (
              <p className="theme-muted text-sm py-8 text-center">Menu non communiqué pour aujourd’hui.</p>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="theme-muted text-xs font-medium">
                  Déjeuner · {formatShortDate(todayMenu.date)}
                </div>
                {[
                  { label: 'Entrée', items: todayMenu.lunch.entry },
                  { label: 'Plat', items: todayMenu.lunch.main },
                  { label: 'Accompagnement', items: todayMenu.lunch.side },
                  { label: 'Dessert', items: todayMenu.lunch.dessert },
                ]
                  .filter((g) => g.items && g.items.length > 0)
                  .map((group) => (
                    <div key={group.label} className="theme-surface-alt theme-border rounded-xl border px-3 py-2">
                      <span className="theme-muted text-xs font-semibold">{group.label} : </span>
                      <span className="text-xs font-medium">
                        {group.items!.map((f) => f?.name).filter(Boolean).join(', ')}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
