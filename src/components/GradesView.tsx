import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Award, ChevronDown, ChevronUp, GraduationCap } from 'lucide-react';
import { formatGradeValue, formatShortDate } from '../lib/formatters';
import { fetchWithOfflineCache } from '../lib/pronoteApi';
import type { EvaluationItem, GradesBundle, PeriodItem, SessionState } from '../types/pronote';

interface GradesViewProps {
  session: SessionState;
  initialTab?: 'notes' | 'competences';
  refreshSignal: number;
  onCacheStatus: (info: { fromCache: boolean; savedAt: string } | null) => void;
}

export const GradesView: React.FC<GradesViewProps> = ({
  session,
  initialTab = 'notes',
  refreshSignal,
  onCacheStatus,
}) => {
  const [mode, setMode] = useState<'notes' | 'competences'>(initialTab);
  const [viewMode, setViewMode] = useState<'matieres' | 'chronologique'>('matieres');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [bundle, setBundle] = useState<GradesBundle | null>(null);
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [evalPeriods, setEvalPeriods] = useState<PeriodItem[]>([]);
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const pQuery = selectedPeriodId ? `?periodId=${encodeURIComponent(selectedPeriodId)}` : '';
    const periodKey = selectedPeriodId || 'default';

    if (mode === 'notes') {
      fetchWithOfflineCache<GradesBundle>({
        endpoint: `/api/pronote/grades${pQuery}`,
        cacheKey: `grades:${session.activeResource.id}:${periodKey}`,
        cacheLabel: 'Notes et moyennes',
        cacheCategory: 'Notes',
        sessionToken: session.sessionToken,
        offlineMode: session.offlineMode,
      })
        .then((res) => {
          if (!active) return;
          setBundle(res.data);
          if (!selectedPeriodId && res.data.period?.id) {
            setSelectedPeriodId(res.data.period.id);
          }
          onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Erreur de chargement des notes');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      fetchWithOfflineCache<{ period: PeriodItem; periods: PeriodItem[]; items: EvaluationItem[] }>({
        endpoint: `/api/pronote/evaluations${pQuery}`,
        cacheKey: `evaluations:${session.activeResource.id}:${periodKey}`,
        cacheLabel: 'Compétences',
        cacheCategory: 'Compétences',
        sessionToken: session.sessionToken,
        offlineMode: session.offlineMode,
      })
        .then((res) => {
          if (!active) return;
          setEvaluations(res.data.items || []);
          setEvalPeriods(res.data.periods || []);
          if (!selectedPeriodId && res.data.period?.id) {
            setSelectedPeriodId(res.data.period.id);
          }
          onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Erreur de chargement des compétences');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [mode, selectedPeriodId, session.activeResource.id, session.sessionToken, session.offlineMode, refreshSignal]);

  const gradesBySubject = useMemo(() => {
    const map = new Map<string, GradesBundle['overview']['grades']>();
    for (const g of bundle?.overview?.grades || []) {
      const subId = g?.subject?.id || g?.subject?.name || 'autre';
      const list = map.get(subId) || [];
      list.push(g);
      map.set(subId, list);
    }
    return map;
  }, [bundle]);

  const sortedGrades = useMemo(() => {
    return (bundle?.overview?.grades || [])
      .slice()
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [bundle]);

  const instancePeriods = session.instance?.periods || [];
  const periods =
    mode === 'notes'
      ? bundle?.periods || instancePeriods
      : evalPeriods.length
      ? evalPeriods
      : instancePeriods;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="theme-surface theme-border rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {mode === 'notes' ? (
            <GraduationCap className="h-5 w-5 theme-accent-text shrink-0" />
          ) : (
            <Award className="h-5 w-5 theme-accent-text shrink-0" />
          )}
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold">
              {mode === 'notes' ? 'Notes et moyennes' : 'Évaluations par compétences'}
            </h1>
            <p className="theme-muted text-xs">Suivi des résultats scolaires par période</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="theme-surface-alt theme-border grid grid-cols-2 gap-1 rounded-xl border p-1">
            <button
              type="button"
              onClick={() => setMode('notes')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] ${
                mode === 'notes' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              Notes
            </button>
            <button
              type="button"
              onClick={() => setMode('competences')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] ${
                mode === 'competences' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              Compétences
            </button>
          </div>

          {periods.length > 0 && (
            <select
              value={selectedPeriodId}
              onChange={(e) => setSelectedPeriodId(e.target.value)}
              className="theme-surface-alt theme-border rounded-xl border px-3 py-2 text-xs font-semibold min-h-[44px]"
              aria-label="Choisir la période"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="theme-surface theme-border rounded-2xl border h-24 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="mt-2 font-semibold">{error}</p>
        </div>
      ) : mode === 'notes' && bundle ? (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="theme-surface theme-border rounded-2xl border p-4">
              <div className="theme-muted text-xs font-medium">Moyenne générale élève</div>
              <div className="font-mono-nums text-2xl font-bold theme-accent-text mt-1">
                {formatGradeValue(bundle.overview.overallAverage)}
                <span className="text-sm theme-muted font-normal"> / 20</span>
              </div>
            </div>
            <div className="theme-surface theme-border rounded-2xl border p-4">
              <div className="theme-muted text-xs font-medium">Moyenne de la classe</div>
              <div className="font-mono-nums text-2xl font-bold mt-1">
                {formatGradeValue(bundle.overview.classAverage)}
                <span className="text-sm theme-muted font-normal"> / 20</span>
              </div>
            </div>
            <div className="theme-surface theme-border rounded-2xl border p-4">
              <div className="theme-muted text-xs font-medium">Notes enregistrées</div>
              <div className="font-mono-nums text-2xl font-bold mt-1">{bundle.overview?.grades?.length ?? 0}</div>
            </div>
          </div>

          {/* Sub-view switcher */}
          <div className="theme-surface theme-border inline-flex rounded-xl border p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewMode('matieres')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold min-h-[36px] ${
                viewMode === 'matieres' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              Par matière
            </button>
            <button
              type="button"
              onClick={() => setViewMode('chronologique')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold min-h-[36px] ${
                viewMode === 'chronologique' ? 'theme-accent-bg' : 'theme-muted'
              }`}
            >
              Ordre chronologique
            </button>
          </div>

          {viewMode === 'matieres' ? (
            (bundle.overview?.subjectsAverages || []).length === 0 ? (
              <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
                Aucune moyenne disponible pour cette période.
              </div>
            ) : (
              <div className="space-y-3">
                {(bundle.overview?.subjectsAverages || []).map((sub, subIdx) => {
                  const subKey = sub.subject?.id || sub.subject?.name || String(subIdx);
                  const isOpen = expandedSubject === subKey;
                  const subGrades = gradesBySubject.get(subKey) || [];
                  return (
                    <div
                      key={subKey}
                      className="theme-surface theme-border rounded-2xl border overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedSubject(isOpen ? null : subKey)}
                        className="w-full text-left px-4 sm:px-5 py-4 flex items-center justify-between gap-4 hover:opacity-90 min-h-[64px]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: sub.backgroundColor || 'var(--accent)' }}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">{sub.subject?.name || 'Matière'}</div>
                            <div className="theme-muted text-xs mt-0.5 font-mono-nums">
                              Classe : {formatGradeValue(sub.class_average)}
                              {sub.min && sub.max
                                ? ` · Min ${formatGradeValue(sub.min)} · Max ${formatGradeValue(sub.max)}`
                                : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="font-mono-nums text-lg font-bold theme-accent-text">
                              {formatGradeValue(sub.student)}
                            </div>
                            <div className="theme-muted text-[11px] font-mono-nums">
                              {subGrades.length} note{subGrades.length > 1 ? 's' : ''}
                            </div>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="h-4 w-4 theme-muted" />
                          ) : (
                            <ChevronDown className="h-4 w-4 theme-muted" />
                          )}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="theme-border border-t px-4 sm:px-5 py-3 space-y-2">
                          {subGrades.length === 0 ? (
                            <p className="theme-muted text-xs py-2">Détail des notes non communiqué.</p>
                          ) : (
                            subGrades.map((g) => (
                              <div
                                key={g.id}
                                className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-medium truncate">
                                    {g.comment || 'Évaluation'}
                                  </div>
                                  <div className="theme-muted text-xs mt-0.5 font-mono-nums">
                                    {formatShortDate(g.date)} · Coef. {g.coefficient}
                                    {g.average ? ` · Moy. classe ${formatGradeValue(g.average)}` : ''}
                                  </div>
                                </div>
                                <div className="font-mono-nums text-base font-bold shrink-0">
                                  {formatGradeValue(g.value)}
                                  <span className="text-xs theme-muted font-normal">
                                    /{formatGradeValue(g.outOf)}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : sortedGrades.length === 0 ? (
            <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
              Aucune note pour cette période.
            </div>
          ) : (
            <div className="theme-surface theme-border rounded-2xl border divide-y theme-border">
              {sortedGrades.map((g) => (
                <div key={g.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">{g.subject?.name || 'Matière'}</div>
                    <div className="theme-muted text-xs mt-0.5 truncate">
                      {formatShortDate(g.date)}
                      {g.comment ? ` · ${g.comment}` : ''} · Coef. {g.coefficient}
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
              ))}
            </div>
          )}
        </>
      ) : evaluations.length === 0 ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
          Aucune évaluation par compétences sur cette période.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {evaluations.map((ev) => (
            <div key={ev.id} className="theme-surface theme-border rounded-2xl border p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{ev.subject?.name || 'Matière'}</div>
                  <div className="theme-muted text-xs mt-0.5">
                    {ev.name} · {formatShortDate(ev.date)}
                  </div>
                </div>
                <span className="theme-muted text-xs font-mono-nums shrink-0">Coef. {ev.coefficient}</span>
              </div>
              <div className="space-y-1.5">
                {(ev.skills || []).map((sk) => (
                  <div
                    key={sk.id}
                    className="theme-surface-alt theme-border rounded-xl border px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="truncate">{sk.itemName || sk.domainName}</span>
                    <span className="theme-accent-text font-bold shrink-0">{sk.abbreviation || sk.level}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
