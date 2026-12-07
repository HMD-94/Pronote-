import React, { useEffect, useState } from 'react';
import {
  Check,
  Database,
  HardDrive,
  Loader2,
  Palette,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Snowflake,
  Sparkles,
  Trash2, LogOut } from 'lucide-react';
import { formatBytes, formatRelativeDateTime } from '../lib/formatters';
import {
  clearAllCachedPages,
  listCachedPages,
  saveCachedPage,
} from '../lib/offlineCache';
import type { CachedPageRecord } from '../lib/offlineCache';
import { safeReadJson } from '../lib/pronoteApi';
import {
  ACCENT_SWATCHES,
  DEFAULT_THEME_PREFS,
  THEME_PRESETS,
} from '../lib/themes';
import type { ThemePreferences } from '../lib/themes';
import type { SessionState } from '../types/pronote';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  onLogout?: () => void;
  session: SessionState | null;
  themePrefs: ThemePreferences;
  onUpdateThemePrefs: (next: ThemePreferences) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onLogout,
  session,
  themePrefs,
  onUpdateThemePrefs,
}) => {
  const [cachedPages, setCachedPages] = useState<Array<Omit<CachedPageRecord, 'data'>>>([]);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const loadCacheList = async () => {
    const list = await listCachedPages();
    setCachedPages(list);
  };

  useEffect(() => {
    loadCacheList();
  }, []);

  const currentPreset = THEME_PRESETS.find((t) => t.id === themePrefs.themeId) || THEME_PRESETS[0];
  const activeAccent = themePrefs.customAccent || currentPreset.defaultAccent;

  const handleSelectTheme = (themeId: string) => {
    onUpdateThemePrefs({
      ...themePrefs,
      themeId,
      // Reset custom accent when picking a curated preset so its signature colors shine immediately
      customAccent: null,
    });
  };

  const handleSelectAccent = (hex: string) => {
    onUpdateThemePrefs({
      ...themePrefs,
      customAccent: hex,
    });
  };

  const handleSyncAllForOffline = async () => {
    if (!session || !session.sessionToken || session.offlineMode) return;
    setSyncingAll(true);
    setSyncMessage(null);
    try {
      const res = await fetch('/api/pronote/sync-all', {
        headers: {
          Authorization: `Bearer ${session.sessionToken}`,
        },
      });
      if (!res.ok) {
        throw new Error('Impossible de synchroniser toutes les pages.');
      }
      const bundle = await safeReadJson<Record<string, any>>(res);
      const resId = session.activeResource.id;

      // Save dashboard
      await saveCachedPage(`dashboard:${resId}`, 'Page d’accueil', 'Accueil', {
        currentWeek: bundle.currentWeek,
        timetable: bundle.timetables?.[bundle.currentWeek] || null,
        nextTimetable: bundle.timetables?.[bundle.currentWeek + 1] || null,
        assignments: bundle.assignments || [],
        grades: bundle.grades?.overview || null,
        notebook: bundle.notebook?.notebook || null,
        news: bundle.news || null,
        menus: bundle.menus || null,
      });

      // Save timetables
      for (const [wk, tt] of Object.entries(bundle.timetables || {})) {
        await saveCachedPage(`timetable:${resId}:w${wk}`, `Emploi du temps (Semaine ${wk})`, 'Emploi du temps', tt);
      }

      // Save assignments & resources
      await saveCachedPage(
        `assignments:${resId}:w${bundle.currentWeek}`,
        `Travail à faire (Semaine ${bundle.currentWeek})`,
        'Cahier de textes',
        { weekNumber: bundle.currentWeek, items: bundle.assignments || [] }
      );
      await saveCachedPage(
        `resources:${resId}:w${bundle.currentWeek}`,
        `Contenu des cours (Semaine ${bundle.currentWeek})`,
        'Cahier de textes',
        { weekNumber: bundle.currentWeek, items: bundle.resources || [] }
      );

      if (bundle.grades) {
        await saveCachedPage(`grades:${resId}:default`, 'Notes et moyennes', 'Notes', bundle.grades);
      }
      if (bundle.evaluations) {
        await saveCachedPage(`evaluations:${resId}:default`, 'Compétences', 'Compétences', {
          items: bundle.evaluations,
          periods: session.instance?.periods || [],
        });
      }
      if (bundle.notebook) {
        await saveCachedPage(`notebook:${resId}:default`, 'Vie scolaire', 'Vie scolaire', bundle.notebook);
      }
      if (bundle.news) {
        await saveCachedPage(`news:${resId}`, 'Informations & Sondages', 'Informations', bundle.news);
      }
      if (bundle.discussions) {
        await saveCachedPage(`discussions:${resId}`, 'Messagerie', 'Messagerie', bundle.discussions);
      }
      if (bundle.menus) {
        await saveCachedPage(`menus:${resId}`, 'Menu de la cantine', 'Cantine', bundle.menus);
      }

      await loadCacheList();
      setSyncMessage('Toutes vos pages Pronote ont été enregistrées pour une lecture sans connexion.');
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Erreur de synchronisation.');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleClearCache = async () => {
    await clearAllCachedPages();
    await loadCacheList();
    setSyncMessage('Le cache hors-ligne local a été vidé.');
  };

  const totalCacheBytes = cachedPages.reduce((sum, p) => sum + p.sizeBytes, 0);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="theme-surface theme-border rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Palette className="h-5 w-5 theme-accent-text shrink-0" />
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold">Paramètres, Thèmes &amp; Hors-ligne</h1>
            <p className="theme-muted text-xs">
              Personnalisez l’apparence de Pronote+ et gérez la sauvegarde hors-ligne
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onUpdateThemePrefs(DEFAULT_THEME_PREFS)}
          className="theme-surface-alt theme-border inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[44px]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Réinitialiser le thème</span>
        </button>
      </div>

      {/* Section 1: Thèmes Préfaits */}
      <section className="theme-surface theme-border rounded-2xl border p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Sparkles className="h-4 w-4 theme-accent-text" />
              <span>Thèmes préfaits</span>
            </h2>
            <p className="theme-muted text-xs mt-0.5">
              Choisissez un univers visuel complet : Pronote officiel, Noël, Néon, Océan, Sakura...
            </p>
          </div>
          {currentPreset.effect !== 'none' && (
            <button
              type="button"
              onClick={() =>
                onUpdateThemePrefs({ ...themePrefs, effectsEnabled: !themePrefs.effectsEnabled })
              }
              className={`rounded-xl border px-3 py-2 text-xs font-semibold min-h-[40px] inline-flex items-center gap-2 ${
                themePrefs.effectsEnabled ? 'theme-accent-soft theme-accent-border' : 'theme-surface-alt theme-border'
              }`}
            >
              <Snowflake className="h-3.5 w-3.5" />
              <span>Effets {themePrefs.effectsEnabled ? 'activés' : 'désactivés'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {THEME_PRESETS.map((preset) => {
            const isSelected = themePrefs.themeId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectTheme(preset.id)}
                className={`text-left rounded-2xl border p-3.5 transition-all min-h-[112px] flex flex-col justify-between ${
                  isSelected
                    ? 'theme-accent-border ring-2 ring-[var(--accent)] theme-surface-alt'
                    : 'theme-surface-alt theme-border hover:opacity-90'
                }`}
              >
                {/* Mini Theme Preview Bar */}
                <div
                  className="w-full h-12 rounded-xl border overflow-hidden flex mb-3"
                  style={{
                    backgroundColor: preset.bgCanvas,
                    borderColor: preset.borderSubtle,
                  }}
                >
                  <div className="w-6 h-full shrink-0" style={{ backgroundColor: preset.sidebarBg }} />
                  <div className="flex-1 p-2 flex items-center justify-between gap-2">
                    <div
                      className="h-3 w-16 rounded"
                      style={{ backgroundColor: preset.bgSurface }}
                    />
                    <div
                      className="h-4 w-8 rounded-md"
                      style={{ backgroundColor: preset.defaultAccent }}
                    />
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display font-bold text-sm">{preset.name}</div>
                    <p className="theme-muted text-[11px] mt-0.5 leading-snug">{preset.tagline}</p>
                  </div>
                  {isSelected && (
                    <span className="theme-accent-bg h-6 w-6 rounded-lg flex items-center justify-center shrink-0">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Couleur d'accentuation */}
      <section className="theme-surface theme-border rounded-2xl border p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold">Couleur d’accentuation</h2>
          <p className="theme-muted text-xs mt-0.5">
            Modifiez la couleur des boutons, onglets actifs, moyennes et barres latérales
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ACCENT_SWATCHES.map((swatch) => {
            const active = activeAccent.toLowerCase() === swatch.hex.toLowerCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => handleSelectAccent(swatch.hex)}
                title={swatch.name}
                className={`rounded-xl border px-3 py-2 flex items-center gap-2 text-xs font-semibold min-h-[44px] transition-transform active:scale-[0.98] ${
                  active ? 'theme-accent-border ring-2 ring-[var(--accent)]' : 'theme-surface-alt theme-border'
                }`}
              >
                <span
                  className="h-4 w-4 rounded-md shrink-0 border border-black/15"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span>{swatch.name}</span>
              </button>
            );
          })}
        </div>

        <div className="theme-surface-alt theme-border rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="custom-accent-picker" className="text-sm font-semibold">
              Couleur personnalisée :
            </label>
            <input
              id="custom-accent-picker"
              type="color"
              value={activeAccent}
              onChange={(e) => handleSelectAccent(e.target.value)}
              className="h-10 w-14 cursor-pointer rounded-lg border-0 bg-transparent p-0"
            />
            <span className="font-mono-nums text-xs font-bold uppercase">{activeAccent}</span>
          </div>
          {themePrefs.customAccent && (
            <button
              type="button"
              onClick={() => onUpdateThemePrefs({ ...themePrefs, customAccent: null })}
              className="theme-accent-text text-xs font-semibold hover:underline"
            >
              Revenir à la couleur du thème
            </button>
          )}
        </div>
      </section>

      {/* Section 3: Sauvegarde Hors-Ligne (Pages déjà vues) */}
      <section className="theme-surface theme-border rounded-2xl border p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <HardDrive className="h-4 w-4 theme-accent-text" />
              <span>Sauvegarde hors-ligne des pages déjà vues</span>
            </h2>
            <p className="theme-muted text-xs mt-0.5">
              Chaque page consultée est automatiquement enregistrée dans l’appareil pour fonctionner sans connexion.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {session && !session.offlineMode && (
              <button
                type="button"
                onClick={handleSyncAllForOffline}
                disabled={syncingAll}
                className="theme-accent-bg rounded-xl px-4 py-2 text-xs font-semibold min-h-[44px] inline-flex items-center gap-2 disabled:opacity-50"
              >
                {syncingAll ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>Tout précharger hors-ligne</span>
              </button>
            )}
            {cachedPages.length > 0 && (
              <button
                type="button"
                onClick={handleClearCache}
                className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[44px] inline-flex items-center gap-2 text-red-500"
              >
                <Trash2 className="h-4 w-4" />
                <span>Vider le cache</span>
              </button>
            )}
          </div>
        </div>

        {syncMessage && (
          <div className="theme-accent-soft rounded-xl p-3 text-xs font-semibold">
            {syncMessage}
          </div>
        )}

        <div className="theme-surface-alt theme-border rounded-xl border p-4">
          <div className="flex items-center justify-between text-xs font-semibold mb-3">
            <span className="inline-flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 theme-accent-text" />
              <span>{cachedPages.length} page{cachedPages.length > 1 ? 's' : ''} en mémoire</span>
            </span>
            <span className="font-mono-nums theme-muted">{formatBytes(totalCacheBytes)}</span>
          </div>

          {cachedPages.length === 0 ? (
            <p className="theme-muted text-xs py-2">
              Aucune page en cache pour l’instant. Naviguez dans l’emploi du temps, les notes ou les devoirs pour les enregistrer automatiquement.
            </p>
          ) : (
            <div className="divide-y theme-border max-h-60 overflow-y-auto">
              {cachedPages.map((page) => (
                <div key={page.key} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{page.label}</div>
                    <div className="theme-muted">
                      {page.category} · Sauvegardé le {formatRelativeDateTime(page.savedAt)}
                    </div>
                  </div>
                  <span className="font-mono-nums theme-muted shrink-0">{formatBytes(page.sizeBytes)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: APK & Installation Mobile */}
      <section className="theme-surface theme-border rounded-2xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold flex items-center gap-2">
            <Smartphone className="h-4 w-4 theme-accent-text" />
            <span>Installation sur téléphone &amp; APK Android</span>
          </h2>
          <p className="theme-muted text-xs max-w-2xl leading-relaxed">
            Ce site inclut un Service Worker et un manifeste PWA complet. Installez-le directement sur Android/iOS ou empaquetez cette URL dans votre APK (Capacitor / WebView / Trusted Web Activity) : le stockage IndexedDB conservera vos pages consultées même en mode avion.
          </p>
        </div>
        <PWAInstallButton />
      </section>

      {/* Compte : la déconnexion mobile vit ici (retirée de l'en-tête) */}
      {onLogout && (
        <section className="lg:hidden theme-surface theme-border rounded-2xl border p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <LogOut className="h-4 w-4 theme-accent-text" />
              <span>Compte</span>
            </h2>
            <p className="theme-muted text-xs">
              {session?.offlineMode ? 'Mode hors-ligne actif.' : 'Te déconnecter de Pronote sur cet appareil.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="theme-surface-alt theme-border rounded-xl border px-4 py-2.5 text-sm font-semibold min-h-[44px] shrink-0"
          >
            {session?.offlineMode ? 'Se connecter' : 'Se déconnecter'}
          </button>
        </section>
      )}
    </div>
  );
};
