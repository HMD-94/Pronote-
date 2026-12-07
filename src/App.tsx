import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Clock,
  GraduationCap,
  Home,
  LogOut,
  Mail,
  Newspaper,
  Settings,
  Music,
  Sparkles,
  Utensils,
  WifiOff,
  X,
} from 'lucide-react';
import {
  clearRefreshToken,
  getOfflineProfile,
  getRefreshToken,
  OfflineSchoolMeta,
  saveOfflineProfile,
  saveRefreshToken,
} from './lib/offlineCache';
import { safeReadJson } from './lib/pronoteApi';
import { formatRelativeDateTime } from './lib/formatters';
import {
  applyThemeToDocument,
  loadThemePreferences,
  saveThemePreferences,
} from './lib/themes';
import type { ThemePreferences } from './lib/themes';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { DashboardView } from './components/DashboardView';
import logo from './assets/logo.png';
import { AlertsPopup } from './components/AlertsPopup';
import { MusicWindow, type MusicState } from './components/MusicWindow';
import { AssistantChat } from './components/AssistantChat';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GradesView } from './components/GradesView';
import { HomeworkView } from './components/HomeworkView';
import { MenusView, NewsView, MessagesView, VieScolaireView } from './components/LifeAndNewsViews';
import { LoginScreen } from './components/LoginScreen';
import { SettingsView } from './components/SettingsView';
import { ThemeEffects } from './components/ThemeEffects';
import { TimetableView } from './components/TimetableView';
import type { AppSection, SessionState } from './types/pronote';

interface NavItem {
  id: AppSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'accueil', label: 'Page d’accueil', shortLabel: 'Accueil', icon: Home },
  { id: 'emploi-du-temps', label: 'Emploi du temps', shortLabel: 'Cours', icon: Calendar },
  { id: 'cahier-de-textes', label: 'Cahier de textes', shortLabel: 'Devoirs', icon: BookOpen },
  { id: 'notes', label: 'Notes', shortLabel: 'Notes', icon: GraduationCap },
  { id: 'competences', label: 'Compétences', shortLabel: 'Compét.', icon: Award },
  { id: 'vie-scolaire', label: 'Vie scolaire', shortLabel: 'Vie scol.', icon: Clock },
  { id: 'messagerie', label: 'Messagerie', shortLabel: 'Messages', icon: Mail },
  { id: 'informations', label: 'Informations', shortLabel: 'Infos', icon: Newspaper },
  { id: 'cantine', label: 'Menu cantine', shortLabel: 'Cantine', icon: Utensils },
  { id: 'parametres', label: 'Paramètres & Thèmes', shortLabel: 'Thèmes', icon: Settings },
];

const MOBILE_TABS: AppSection[] = ['accueil', 'emploi-du-temps', 'cahier-de-textes', 'notes', 'parametres'];

let resumeInFlight = false;

export default function App() {
  const isOnline = useOnlineStatus();
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() => loadThemePreferences());
  const [activePreset, setActivePreset] = useState(() => applyThemeToDocument(loadThemePreferences()));
  const [session, setSession] = useState<SessionState | null>(null);
  const [resumingSession, setResumingSession] = useState(true);
  const [activeSection, setActiveSection] = useState<AppSection>('accueil');
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [cacheInfo, setCacheInfo] = useState<{ fromCache: boolean; savedAt: string } | null>(null);

  // Les sections déjà visitées restent montées (simplement cachées) : retour instantané, sans rechargement
  const [visitedSections, setVisitedSections] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setVisitedSections((prev) => (prev.has(activeSection) ? prev : new Set(prev).add(activeSection)));
  }, [activeSection]);
  useEffect(() => {
    if (!session) setVisitedSections(new Set());
  }, [session]);
  const renderKept = (id: string, node: React.ReactNode) =>
    activeSection === id || visitedSections.has(id) ? (
      <div key={id} className={activeSection === id ? '' : 'hidden'}>
        {node}
      </div>
    ) : null;

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [musicState, setMusicState] = useState<MusicState>('closed');
  const [assistantPrompt, setAssistantPrompt] = useState<string | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(false);

  // Message de bienvenue : une seule fois, à la première ouverture après connexion
  useEffect(() => {
    if (!session) return;
    try {
      if (!localStorage.getItem('hmd_welcome_seen')) {
        setWelcomeOpen(true);
      }
    } catch {
      /* ignore */
    }
  }, [session]);

  const closeWelcome = () => {
    setWelcomeOpen(false);
    try {
      localStorage.setItem('hmd_welcome_seen', '1');
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const preset = applyThemeToDocument(themePrefs);
    setActivePreset(preset);
    saveThemePreferences(themePrefs);
  }, [themePrefs]);

  // Relance de la reconnexion automatique quand le réseau revient (ou quand l'app repasse au premier plan)
  const [resumeTick, setResumeTick] = useState(0);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  useEffect(() => {
    const retry = () => {
      if (navigator.onLine && document.visibilityState === 'visible') setResumeTick((t) => t + 1);
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const resume = async () => {
      // Un seul essai à la fois : un jeton Pronote ne sert qu'une fois, deux essais le grilleraient
      if (resumeInFlight) return;
      // Déjà connecté en ligne : rien à relancer
      if (resumeTick > 0 && sessionRef.current && !sessionRef.current.offlineMode) return;
      resumeInFlight = true;
      try {
        const saved = await getRefreshToken();
        if (!saved) return;

        if (!navigator.onLine) {
          const offlineMeta = await getOfflineProfile();
          if (offlineMeta && !cancelled) {
            setSession({
              ...offlineMeta.sessionSnapshot,
              sessionToken: null,
              offlineMode: true,
            });
          }
          return;
        }

        const res = await fetch('/api/pronote/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'token',
            url: saved.url,
            kind: saved.kind,
            username: saved.username,
            token: saved.token,
            deviceUUID: saved.deviceUUID,
            navigatorIdentifier: saved.navigatorIdentifier,
          }),
        });

        if (cancelled) return;

        if (res.ok) {
          const data = await safeReadJson<Record<string, any>>(res);
          if (!data?.sessionToken || !data?.user || !data?.activeResource || !data?.instance) {
            await clearRefreshToken();
            return;
          }
          const resumedSession: SessionState = {
            sessionToken: data.sessionToken,
            offlineMode: false,
            currentWeek: Math.max(1, Number(data.currentWeek) || 1),
            instance: data.instance,
            user: data.user,
            activeResource: data.activeResource,
          };
          const usedUrl = data.refreshInfo?.url || saved.url;
          await saveOfflineProfile(resumedSession, usedUrl);
          if (data.refreshInfo?.token) {
            await saveRefreshToken({
              url: usedUrl,
              kind: data.refreshInfo.kind ?? saved.kind,
              username: data.refreshInfo.username || saved.username,
              token: data.refreshInfo.token,
              deviceUUID: data.deviceUUID || saved.deviceUUID,
              navigatorIdentifier: data.refreshInfo.navigatorIdentifier,
            });
          }
          if (!cancelled) {
            setSession(resumedSession);
          }
        } else if (res.status === 401 || res.status === 403) {
          // On ne supprime le jeton que s'il est réellement refusé (et pas pour un blocage temporaire)
          const errBody = await safeReadJson<{ code?: string }>(res).catch(() => ({} as { code?: string }));
          const definitive = ['BAD_CREDENTIALS', 'AUTHENTICATE_ERROR', 'SESSION_EXPIRED', 'ACCOUNT_DISABLED'];
          if (errBody.code && definitive.includes(errBody.code)) {
            await clearRefreshToken();
          } else {
            const offlineMeta = await getOfflineProfile();
            if (offlineMeta?.sessionSnapshot?.activeResource && !cancelled) {
              setSession({ ...offlineMeta.sessionSnapshot, sessionToken: null, offlineMode: true });
            }
          }
        } else {
          const offlineMeta = await getOfflineProfile();
          if (
            offlineMeta?.sessionSnapshot?.activeResource &&
            offlineMeta.sessionSnapshot.user &&
            offlineMeta.sessionSnapshot.instance &&
            !cancelled
          ) {
            setSession({
              ...offlineMeta.sessionSnapshot,
              sessionToken: null,
              offlineMode: true,
            });
          }
        }
      } catch {
        const offlineMeta = await getOfflineProfile();
        if (
          offlineMeta?.sessionSnapshot?.activeResource &&
          offlineMeta.sessionSnapshot.user &&
          offlineMeta.sessionSnapshot.instance &&
          !cancelled
        ) {
          setSession({
            ...offlineMeta.sessionSnapshot,
            sessionToken: null,
            offlineMode: true,
          });
        }
      } finally {
        resumeInFlight = false;
        if (!cancelled) {
          setResumingSession(false);
        }
      }
    };
    resume();
    return () => {
      cancelled = true;
    };
  }, [resumeTick]);

  const handleLoginSuccess = (newSession: SessionState) => {
    setSession(newSession);
    setActiveSection('accueil');
    setCacheInfo(null);
  };

  const handleOpenOffline = (meta: OfflineSchoolMeta) => {
    if (!meta?.sessionSnapshot?.activeResource || !meta.sessionSnapshot.user || !meta.sessionSnapshot.instance) {
      return;
    }
    setSession({
      ...meta.sessionSnapshot,
      sessionToken: null,
      offlineMode: true,
    });
    setActiveSection('accueil');
  };

  const handleLogout = async () => {
    if (session?.sessionToken) {
      await fetch('/api/pronote/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.sessionToken}` },
      }).catch(() => undefined);
    }
    await clearRefreshToken();
    setSession(null);
    setCacheInfo(null);
  };

  const handleSwitchChild = async (index: number) => {
    if (!session?.sessionToken || session.offlineMode) return;
    try {
      const res = await fetch('/api/pronote/switch-child', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.sessionToken}`,
        },
        body: JSON.stringify({ index }),
      });
      if (res.ok) {
        const data = await safeReadJson<Record<string, any>>(res);
        setSession({
          sessionToken: data.sessionToken,
          offlineMode: false,
          currentWeek: data.currentWeek,
          instance: data.instance,
          user: data.user,
          activeResource: data.activeResource,
        });
        setRefreshSignal((s) => s + 1);
      }
    } catch {
      // ignore
    }
  };

  return (
    <>
      <ThemeEffects effect={activePreset.effect} enabled={themePrefs.effectsEnabled} />

      {resumingSession ? (
        <div className="theme-canvas min-h-screen flex flex-col items-center justify-center p-6 text-center">
          <img src={logo} alt="HMD" className="h-16 w-16 rounded-2xl mb-4 animate-pulse" />
          <p className="font-display text-base font-bold">Reconnexion à votre espace Pronote…</p>
          <p className="theme-muted text-xs mt-1">Synchronisation du jeton sécurisé</p>
        </div>
      ) : !session ? (
        <LoginScreen
          onLoginSuccess={handleLoginSuccess}
          onOpenOffline={handleOpenOffline}
          isOnline={isOnline}
        />
      ) : (
        <div className="theme-canvas min-h-screen flex flex-col lg:flex-row">
          {/* Desktop Pronote Sidebar */}
          <aside
            className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              color: 'var(--sidebar-text)',
            }}
          >
            <div className="px-5 py-5 border-b border-white/15">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-xl font-extrabold tracking-tight">Pronote+</div>
                <span className="text-[11px] font-semibold opacity-80">Espace</span>
              </div>
              <div className="mt-3 text-xs font-medium opacity-90 truncate">
                {session.activeResource?.establishmentName || 'Établissement'}
              </div>
              <div className="text-xs opacity-75 truncate">
                {session.activeResource?.name || session.user?.name || 'Élève'}
                {session.activeResource?.className ? ` · ${session.activeResource.className}` : ''}
              </div>
            </div>

            {(session.user?.resources?.length ?? 0) > 1 && !session.offlineMode && (
              <div className="px-4 py-3 border-b border-white/15">
                <select
                  value={Math.max(
                    0,
                    session.user.resources.findIndex((r) => r.id === session.activeResource?.id)
                  )}
                  onChange={(e) => handleSwitchChild(Number(e.target.value))}
                  className="w-full rounded-xl bg-black/20 px-3 py-2 text-xs font-semibold text-white outline-none"
                  aria-label="Changer d'élève"
                >
                  {session.user.resources.map((r, idx) => (
                    <option key={r.id || idx} value={idx} className="text-slate-900">
                      {r.name} {r.className ? `(${r.className})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setCacheInfo(null);
                    }}
                    className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors min-h-[44px] text-left"
                    style={{
                      backgroundColor: active ? 'var(--sidebar-surface)' : 'transparent',
                      color: active ? 'var(--sidebar-text)' : 'var(--sidebar-text-muted)',
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-white/15">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold opacity-85 hover:opacity-100 min-h-[44px]"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{session.offlineMode ? 'Se connecter' : 'Déconnexion'}</span>
              </button>
            </div>
          </aside>

          {/* Main Workspace Area */}
          <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-6">
            {/* Compact Top Header */}
            <header
              className="sticky top-0 z-20 theme-border border-b px-4 sm:px-6 py-3 flex items-center justify-between gap-3 backdrop-blur-md"
              style={{ backgroundColor: 'var(--header-bg)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <img src={logo} alt="HMD" className="lg:hidden h-8 w-8 rounded-lg shrink-0" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm sm:text-base truncate">
                    {NAV_ITEMS.find((i) => i.id === activeSection)?.label}
                  </div>
                  {(session.offlineMode || !isOnline || cacheInfo?.fromCache) && (
                    <div className="text-[11px] font-semibold text-amber-500 flex items-center gap-1.5 truncate">
                      <WifiOff className="h-3 w-3 shrink-0" />
                      <span>
                        Mode hors-ligne
                        {cacheInfo?.savedAt ? ` · Sauvegardé le ${formatRelativeDateTime(cacheInfo.savedAt)}` : ''}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMusicState((s) => (s === 'closed' || s === 'minimized' ? 'open' : s))}
                  title="HMD Music"
                  className="theme-surface-alt theme-border rounded-xl border min-h-[40px] min-w-[40px] inline-flex items-center justify-center active:scale-[0.98] transition-transform"
                  aria-label="Ouvrir HMD Music"
                >
                  <Music className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setAssistantOpen(true)}
                  title="Discuter avec HMD"
                  className="hmd-gold rounded-xl min-h-[40px] min-w-[40px] inline-flex items-center justify-center active:scale-[0.98] transition-transform"
                  aria-label="Ouvrir l’assistant IA"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Mobile Secondary Section Strip */}
            <div className="lg:hidden theme-surface theme-border border-b px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
              {NAV_ITEMS.filter((i) => !MOBILE_TABS.includes(i.id)).map((item) => {
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] ${
                      active ? 'theme-accent-bg' : 'theme-surface-alt theme-muted'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Page Content */}
            <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
              <ErrorBoundary
                key={activeSection}
                onResetView={() => {
                  setActiveSection('accueil');
                  setRefreshSignal((s) => s + 1);
                }}
                onResetSession={handleLogout}
              >
                {renderKept('accueil', (
                  <DashboardView
                    session={session}
                    onNavigate={(s) => setActiveSection(s)}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                    onAskAssistant={(prompt) => {
                      setAssistantPrompt(prompt);
                      setAssistantOpen(true);
                    }}
                  />
                ))}
                {renderKept('emploi-du-temps', (
                  <TimetableView
                    session={session}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                  />
                ))}
                {renderKept('cahier-de-textes', (
                  <HomeworkView
                    session={session}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                  />
                ))}
                {(activeSection === 'notes' || activeSection === 'competences') && (
                  <GradesView
                    session={session}
                    initialTab={activeSection === 'competences' ? 'competences' : 'notes'}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                  />
                )}
                {renderKept('vie-scolaire', (
                  <VieScolaireView
                    session={session}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                  />
                ))}
                {renderKept('messagerie', (
                  <MessagesView
                    session={session}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                  />
                ))}
                {renderKept('informations', (
                  <NewsView
                    session={session}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                  />
                ))}
                {renderKept('cantine', (
                  <MenusView
                    session={session}
                    refreshSignal={refreshSignal}
                    onCacheStatus={setCacheInfo}
                  />
                ))}
                {activeSection === 'parametres' && (
                  <SettingsView
                    onLogout={handleLogout}
                    session={session}
                    themePrefs={themePrefs}
                    onUpdateThemePrefs={setThemePrefs}
                  />
                )}
              </ErrorBoundary>
            </main>
          </div>

          {/* Mobile Fixed Bottom Navigation Bar (APK-ready thumb zone) */}
          <nav
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 theme-surface theme-border border-t pb-safe backdrop-blur-md"
            style={{ backgroundColor: 'var(--header-bg)' }}
          >
            <div className="grid grid-cols-5 h-16 items-center">
              {MOBILE_TABS.map((tabId) => {
                const item = NAV_ITEMS.find((n) => n.id === tabId)!;
                const Icon = item.icon;
                const active = activeSection === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveSection(tabId)}
                    className={`flex flex-col items-center justify-center h-full px-1 transition-colors ${
                      active ? 'theme-accent-text font-bold' : 'theme-muted font-medium'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-[10px] mt-1 tracking-tight truncate max-w-full">
                      {item.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      <MusicWindow
        state={musicState}
        onMinimize={() => setMusicState('minimized')}
        onRestore={() => setMusicState('open')}
        onClose={() => setMusicState('closed')}
      />

      {session && !welcomeOpen && <AlertsPopup session={session} />}

      {session && (
        <AssistantChat
          session={session}
          open={assistantOpen}
          onClose={() => setAssistantOpen(false)}
          initialPrompt={assistantPrompt}
          onPromptConsumed={() => setAssistantPrompt(null)}
        />
      )}

      {session && welcomeOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="theme-surface theme-border w-full max-w-sm rounded-2xl border p-6 shadow-xl text-center">
            <img src={logo} alt="HMD" className="h-20 w-20 rounded-2xl mx-auto mb-4" />
            <p className="font-display text-lg font-bold leading-snug">
              Salut je suis HMD, j’ai créé ça, profite bien
            </p>
            <button
              type="button"
              onClick={closeWelcome}
              className="theme-accent-bg mt-5 w-full rounded-xl px-4 py-3 text-sm font-semibold min-h-[44px]"
            >
              C’est parti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
