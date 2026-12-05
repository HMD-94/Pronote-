import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Mail,
  Newspaper,
  Send,
  Utensils,
} from 'lucide-react';
import { formatLongDate, formatRelativeDateTime, formatShortDate, stripHtml } from '../lib/formatters';
import { fetchWithOfflineCache, postPronoteAction } from '../lib/pronoteApi';
import type {
  DiscussionMessageItem,
  DiscussionSummary,
  NewsItemView,
  NotebookBundle,
  SessionState,
  WeekMenuBundle,
} from '../types/pronote';

interface SharedViewProps {
  session: SessionState;
  refreshSignal: number;
  onCacheStatus: (info: { fromCache: boolean; savedAt: string } | null) => void;
}

export const VieScolaireView: React.FC<SharedViewProps> = ({
  session,
  refreshSignal,
  onCacheStatus,
}) => {
  const [periodId, setPeriodId] = useState('');
  const [bundle, setBundle] = useState<NotebookBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const pQuery = periodId ? `?periodId=${encodeURIComponent(periodId)}` : '';
    fetchWithOfflineCache<NotebookBundle>({
      endpoint: `/api/pronote/notebook${pQuery}`,
      cacheKey: `notebook:${session.activeResource.id}:${periodId || 'default'}`,
      cacheLabel: 'Vie scolaire',
      cacheCategory: 'Vie scolaire',
      sessionToken: session.sessionToken,
      offlineMode: session.offlineMode,
    })
      .then((res) => {
        if (!active) return;
        setBundle(res.data);
        if (!periodId && res.data.period?.id) setPeriodId(res.data.period.id);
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
  }, [periodId, session.activeResource.id, session.sessionToken, session.offlineMode, refreshSignal]);

  const nb = bundle?.notebook;
  const periods = bundle?.periods || session.instance?.periods || [];

  return (
    <div className="space-y-5">
      <div className="theme-surface theme-border rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Clock className="h-5 w-5 theme-accent-text shrink-0" />
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold">Vie scolaire</h1>
            <p className="theme-muted text-xs">Absences, retards, punitions et observations</p>
          </div>
        </div>
        {periods.length > 0 && (
          <select
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="theme-surface-alt theme-border rounded-xl border px-3 py-2 text-xs font-semibold min-h-[44px]"
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading && !nb ? (
        <div className="theme-surface theme-border rounded-2xl border h-48 animate-pulse" />
      ) : error && !nb ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="mt-2 font-semibold">{error}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Absences */}
          <section className="theme-surface theme-border rounded-2xl border p-5 space-y-3">
            <h2 className="font-display font-bold text-base">
              Absences ({nb?.absences?.length || 0})
            </h2>
            {!nb?.absences?.length ? (
              <p className="theme-muted text-sm py-4">Aucune absence enregistrée.</p>
            ) : (
              <div className="space-y-2.5">
                {nb.absences.map((a) => (
                  <div key={a.id} className="theme-surface-alt theme-border rounded-xl border p-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        Du {formatRelativeDateTime(a.startDate)} au {formatRelativeDateTime(a.endDate)}
                      </span>
                      <span
                        className={`text-xs font-bold shrink-0 ${
                          a.justified ? 'text-emerald-500' : 'text-amber-500'
                        }`}
                      >
                        {a.justified ? 'Justifiée' : 'Non justifiée'}
                      </span>
                    </div>
                    <div className="theme-muted text-xs mt-1 font-mono-nums">
                      Durée : {a.hoursMissed ?? 0}h{String(a.minutesMissed ?? 0).padStart(2, '0')}
                      {a.reason ? ` · Motif : ${a.reason}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Retards */}
          <section className="theme-surface theme-border rounded-2xl border p-5 space-y-3">
            <h2 className="font-display font-bold text-base">Retards ({nb?.delays?.length || 0})</h2>
            {!nb?.delays?.length ? (
              <p className="theme-muted text-sm py-4">Aucun retard enregistré.</p>
            ) : (
              <div className="space-y-2.5">
                {nb.delays.map((d) => (
                  <div key={d.id} className="theme-surface-alt theme-border rounded-xl border p-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{formatRelativeDateTime(d.date)}</span>
                      <span className="font-mono-nums text-xs font-bold">{d.minutes} min</span>
                    </div>
                    <div className="theme-muted text-xs mt-1">
                      {d.justified ? 'Justifié' : 'Non justifié'}
                      {d.reason ? ` · ${d.reason}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Observations */}
          <section className="theme-surface theme-border rounded-2xl border p-5 space-y-3">
            <h2 className="font-display font-bold text-base">
              Observations &amp; Encouragements ({nb?.observations?.length || 0})
            </h2>
            {!nb?.observations?.length ? (
              <p className="theme-muted text-sm py-4">Aucune observation.</p>
            ) : (
              <div className="space-y-2.5">
                {nb.observations.map((obs) => (
                  <div key={obs.id} className="theme-surface-alt theme-border rounded-xl border p-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{obs.name}</span>
                      <span className="theme-muted text-xs font-mono-nums">{formatShortDate(obs.date)}</span>
                    </div>
                    {(obs.subject || obs.reason) && (
                      <div className="theme-muted text-xs mt-1">
                        {obs.subject?.name}
                        {obs.reason ? ` · ${obs.reason}` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Punitions */}
          <section className="theme-surface theme-border rounded-2xl border p-5 space-y-3">
            <h2 className="font-display font-bold text-base">
              Punitions ({nb?.punishments?.length || 0})
            </h2>
            {!nb?.punishments?.length ? (
              <p className="theme-muted text-sm py-4">Aucune punition.</p>
            ) : (
              <div className="space-y-2.5">
                {nb.punishments.map((p) => (
                  <div key={p.id} className="theme-surface-alt theme-border rounded-xl border p-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{p.title}</span>
                      <span className="theme-muted text-xs font-mono-nums">{formatShortDate(p.dateGiven)}</span>
                    </div>
                    <div className="theme-muted text-xs mt-1">
                      Par {p.giver}
                      {p.reasons?.length ? ` · ${p.reasons.join(', ')}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export const MessagesView: React.FC<SharedViewProps> = ({
  session,
  refreshSignal,
  onCacheStatus,
}) => {
  const [items, setItems] = useState<DiscussionSummary[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [messages, setMessages] = useState<DiscussionMessageItem[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchWithOfflineCache<{ items: DiscussionSummary[] }>({
      endpoint: '/api/pronote/discussions',
      cacheKey: `discussions:${session.activeResource.id}`,
      cacheLabel: 'Messagerie',
      cacheCategory: 'Messagerie',
      sessionToken: session.sessionToken,
      offlineMode: session.offlineMode,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.data.items || []);
        onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erreur de chargement de la messagerie');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.activeResource.id, session.sessionToken, session.offlineMode, refreshSignal]);

  const openDiscussion = async (index: number) => {
    setSelectedIdx(index);
    setLoadingThread(true);
    try {
      const res = await fetchWithOfflineCache<{ sents: DiscussionMessageItem[] }>({
        endpoint: `/api/pronote/discussions/${index}/messages`,
        cacheKey: `discussion_thread:${session.activeResource.id}:${index}`,
        cacheLabel: `Discussion #${index + 1}`,
        cacheCategory: 'Messagerie',
        sessionToken: session.sessionToken,
        offlineMode: session.offlineMode,
      });
      setMessages(res.data.sents || []);
    } catch {
      setMessages([]);
    } finally {
      setLoadingThread(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIdx === null || !replyText.trim() || session.offlineMode) return;
    setSending(true);
    try {
      const res = await postPronoteAction<{ sents: DiscussionMessageItem[] }>(
        `/api/pronote/discussions/${selectedIdx}/reply`,
        session.sessionToken,
        { content: replyText.trim() }
      );
      setMessages(res.sents || []);
      setReplyText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi impossible');
    } finally {
      setSending(false);
    }
  };

  const selectedDisc = selectedIdx !== null ? items.find((i) => i.index === selectedIdx) : null;

  return (
    <div className="space-y-5">
      <div className="theme-surface theme-border rounded-2xl border p-4 flex items-center gap-3">
        <Mail className="h-5 w-5 theme-accent-text shrink-0" />
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold">Messagerie</h1>
          <p className="theme-muted text-xs">Discussions avec les enseignants et la vie scolaire</p>
        </div>
      </div>

      {loading ? (
        <div className="theme-surface theme-border rounded-2xl border h-64 animate-pulse" />
      ) : error && items.length === 0 ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="mt-2 font-semibold">{error}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 theme-surface theme-border rounded-2xl border divide-y theme-border overflow-hidden">
            {items.length === 0 ? (
              <div className="p-8 text-center theme-muted text-sm">Aucune discussion.</div>
            ) : (
              items.map((disc) => (
                <button
                  key={disc.index}
                  type="button"
                  onClick={() => openDiscussion(disc.index)}
                  className={`w-full text-left px-4 py-3.5 transition-colors min-h-[64px] ${
                    selectedIdx === disc.index ? 'theme-accent-soft' : 'hover:opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{disc.subject}</span>
                    {disc.numberOfMessagesUnread > 0 && (
                      <span className="theme-accent-text text-xs font-bold shrink-0">
                        {disc.numberOfMessagesUnread} non lu
                      </span>
                    )}
                  </div>
                  <div className="theme-muted text-xs mt-1 flex items-center justify-between gap-2">
                    <span className="truncate">{disc.creator || disc.recipientName || 'Établissement'}</span>
                    <span className="font-mono-nums shrink-0">{formatShortDate(disc.date)}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 theme-surface theme-border rounded-2xl border p-5 flex flex-col min-h-[340px]">
            {!selectedDisc ? (
              <div className="flex-1 flex items-center justify-center theme-muted text-sm">
                Sélectionnez une discussion pour lire les messages.
              </div>
            ) : (
              <>
                <div className="theme-border border-b pb-3 mb-4">
                  <h2 className="font-display font-bold text-base">{selectedDisc.subject}</h2>
                  <p className="theme-muted text-xs mt-0.5">
                    {selectedDisc.creator || selectedDisc.recipientName}
                  </p>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto max-h-[420px] pr-1">
                  {loadingThread ? (
                    <p className="theme-muted text-sm">Chargement des messages...</p>
                  ) : messages.length === 0 ? (
                    <p className="theme-muted text-sm">Aucun message disponible hors-ligne pour cette discussion.</p>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className="theme-surface-alt theme-border rounded-xl border p-3.5 text-sm">
                        <div className="flex items-center justify-between gap-2 text-xs theme-muted mb-1.5">
                          <span className="font-semibold theme-accent-text">
                            {m.author?.name || 'Moi'}
                          </span>
                          <span className="font-mono-nums">{formatRelativeDateTime(m.creationDate)}</span>
                        </div>
                        <p className="whitespace-pre-line text-sm leading-relaxed">{stripHtml(m.content)}</p>
                      </div>
                    ))
                  )}
                </div>

                {!selectedDisc.closed && !session.offlineMode && (
                  <form onSubmit={handleSendReply} className="mt-4 pt-3 theme-border border-t flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Répondre à la discussion..."
                      className="theme-surface-alt theme-border flex-1 rounded-xl border px-3.5 py-2 text-sm min-h-[44px]"
                    />
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      className="theme-accent-bg rounded-xl px-4 py-2 text-sm font-semibold min-h-[44px] flex items-center gap-2 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">Envoyer</span>
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const NewsView: React.FC<SharedViewProps> = ({
  session,
  refreshSignal,
  onCacheStatus,
}) => {
  const [items, setItems] = useState<NewsItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchWithOfflineCache<{ items: NewsItemView[] }>({
      endpoint: '/api/pronote/news',
      cacheKey: `news:${session.activeResource.id}`,
      cacheLabel: 'Informations & Sondages',
      cacheCategory: 'Informations',
      sessionToken: session.sessionToken,
      offlineMode: session.offlineMode,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.data.items || []);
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
  }, [session.activeResource.id, session.sessionToken, session.offlineMode, refreshSignal]);

  const acknowledge = async (id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, read: true, acknowledged: true } : it)));
    if (session.offlineMode || !session.sessionToken) return;
    await postPronoteAction(`/api/pronote/news/${encodeURIComponent(id)}/acknowledge`, session.sessionToken).catch(
      () => undefined
    );
  };

  return (
    <div className="space-y-5">
      <div className="theme-surface theme-border rounded-2xl border p-4 flex items-center gap-3">
        <Newspaper className="h-5 w-5 theme-accent-text shrink-0" />
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold">Informations &amp; Sondages</h1>
          <p className="theme-muted text-xs">Annonces officielles de l’établissement</p>
        </div>
      </div>

      {loading ? (
        <div className="theme-surface theme-border rounded-2xl border h-48 animate-pulse" />
      ) : error && items.length === 0 ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="mt-2 font-semibold">{error}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
          Aucune information publiée pour le moment.
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => (
            <article key={item.id} className="theme-surface theme-border rounded-2xl border p-5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-base">
                    {item.title || item.category?.name || 'Information'}
                  </h2>
                  <div className="theme-muted text-xs mt-0.5">
                    {item.author || 'Établissement'}
                    {item.category?.name ? ` · ${item.category.name}` : ''}
                    {item.creationDate ? ` · ${formatShortDate(item.creationDate)}` : ''}
                  </div>
                </div>
                {item.needToAcknowledge && !item.acknowledged && !session.offlineMode && (
                  <button
                    type="button"
                    onClick={() => acknowledge(item.id)}
                    className="theme-accent-bg rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[40px] inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Prendre connaissance</span>
                  </button>
                )}
              </div>
              {item.content && (
                <p className="text-sm leading-relaxed whitespace-pre-line">{stripHtml(item.content)}</p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const MenusView: React.FC<SharedViewProps> = ({
  session,
  refreshSignal,
  onCacheStatus,
}) => {
  const [bundle, setBundle] = useState<WeekMenuBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchWithOfflineCache<WeekMenuBundle>({
      endpoint: '/api/pronote/menus',
      cacheKey: `menus:${session.activeResource.id}`,
      cacheLabel: 'Menu de la cantine',
      cacheCategory: 'Cantine',
      sessionToken: session.sessionToken,
      offlineMode: session.offlineMode,
    })
      .then((res) => {
        if (!active) return;
        setBundle(res.data);
        onCacheStatus({ fromCache: res.fromCache, savedAt: res.savedAt });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Menu non disponible');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.activeResource.id, session.sessionToken, session.offlineMode, refreshSignal]);

  return (
    <div className="space-y-5">
      <div className="theme-surface theme-border rounded-2xl border p-4 flex items-center gap-3">
        <Utensils className="h-5 w-5 theme-accent-text shrink-0" />
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold">Menu de la cantine</h1>
          <p className="theme-muted text-xs">Restauration scolaire de la semaine</p>
        </div>
      </div>

      {loading ? (
        <div className="theme-surface theme-border rounded-2xl border h-48 animate-pulse" />
      ) : error && !bundle ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="mt-2 font-semibold">{error}</p>
        </div>
      ) : !bundle?.days?.length ? (
        <div className="theme-surface theme-border rounded-2xl border p-8 text-center theme-muted text-sm">
          Aucun menu renseigné pour cette semaine.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {bundle.days.map((day) => (
            <div key={day.date} className="theme-surface theme-border rounded-2xl border p-4 space-y-3">
              <h2 className="font-display font-bold text-sm capitalize">
                {formatLongDate(day.date)}
              </h2>
              {day.lunch ? (
                <div className="space-y-2">
                  {[
                    { label: 'Entrée', items: day.lunch.entry },
                    { label: 'Plat principal', items: day.lunch.main },
                    { label: 'Accompagnement', items: day.lunch.side },
                    { label: 'Fromage', items: day.lunch.fromage },
                    { label: 'Dessert', items: day.lunch.dessert },
                  ]
                    .filter((s) => s.items && s.items.length > 0)
                    .map((section) => (
                      <div key={section.label} className="theme-surface-alt theme-border rounded-xl border p-2.5 text-xs">
                        <div className="theme-muted font-semibold mb-0.5">{section.label}</div>
                        <div className="font-medium">
                          {section.items!.map((f) => f?.name).filter(Boolean).join(', ')}
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="theme-muted text-xs">Pas de service renseigné.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
