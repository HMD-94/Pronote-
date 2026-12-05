import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  HardDrive,
  ImageUp,
  KeyRound,
  Loader2,
  Lock,
  QrCode,
  School,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  clearRefreshToken,
  getOfflineProfile,
  listCachedPages,
  saveOfflineProfile,
  saveRefreshToken,
} from '../lib/offlineCache';
import type { OfflineSchoolMeta } from '../lib/offlineCache';
import { safeReadJson } from '../lib/pronoteApi';
import type { SessionState } from '../types/pronote';

interface SchoolResult {
  name: string;
  url: string;
  postalCode: number;
  distance: number;
}

interface SecurityChallengeState {
  challengeId: string;
  shouldCustomPassword: boolean;
  shouldCustomDoubleAuth: boolean;
  shouldEnterPIN: boolean;
  shouldEnterSource: boolean;
}

interface LoginScreenProps {
  onLoginSuccess: (session: SessionState, pronoteUrl: string) => void;
  onOpenOffline: (meta: OfflineSchoolMeta) => void;
  isOnline: boolean;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onOpenOffline,
  isOnline,
}) => {
  const [loginMode, setLoginMode] = useState<'credentials' | 'qrcode'>('credentials');
  const [accountKind, setAccountKind] = useState<6 | 7 | 8>(6);
  const [pronoteUrl, setPronoteUrl] = useState('');
  const [entId, setEntId] = useState('auto');
  const [entList, setEntList] = useState<Array<{ id: string; label: string; region: string }>>([
    { id: 'auto', label: 'Détection automatique (ENT ou Pronote direct)', region: 'Automatique' },
    { id: 'direct', label: 'Identifiants Pronote directs (sans ENT)', region: 'Automatique' },
  ]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // QR Code fields
  const [qrJson, setQrJson] = useState('');
  const [qrPin, setQrPin] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [qrDetectedNotice, setQrDetectedNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanRafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // School search
  const [cityQuery, setCityQuery] = useState('');
  const [searchingSchools, setSearchingSchools] = useState(false);
  const [schoolResults, setSchoolResults] = useState<SchoolResult[]>([]);
  const [instanceStatus, setInstanceStatus] = useState<{
    name: string;
    hasCAS: boolean;
    casURL: string | null;
  } | null>(null);

  // Security 2FA challenge
  const [securityChallenge, setSecurityChallenge] = useState<SecurityChallengeState | null>(null);
  const [challengePin, setChallengePin] = useState('');
  const [challengeDeviceName, setChallengeDeviceName] = useState('Mon Téléphone');
  const [challengePassword, setChallengePassword] = useState('');

  // Offline availability
  const [offlineMeta, setOfflineMeta] = useState<OfflineSchoolMeta | null>(null);
  const [cachedCount, setCachedCount] = useState(0);

  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorNeedsQrSwitch, setErrorNeedsQrSwitch] = useState(false);

  const stopCamera = () => {
    if (scanRafRef.current !== null) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    Promise.all([getOfflineProfile(), listCachedPages()]).then(([meta, pages]) => {
      if (meta && pages.length > 0) {
        setOfflineMeta(meta);
        setCachedCount(pages.length);
        if (!pronoteUrl && meta.pronoteUrl) {
          setPronoteUrl(meta.pronoteUrl);
        }
      }
    });
    fetch('/api/pronote/ents')
      .then((r) => (r.ok ? safeReadJson<{ ents?: Array<{ id: string; label: string; region: string }> }>(r) : null))
      .then((data) => {
        if (data?.ents?.length) {
          setEntList(data.ents);
        }
      })
      .catch(() => {});
    return () => {
      stopCamera();
    };
  }, []);

  const applyDecodedQrText = (rawText: string) => {
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      if (typeof parsed.url === 'string' && typeof parsed.jeton === 'string' && typeof parsed.login === 'string') {
        setQrJson(rawText);
        setQrDetectedNotice('QR Code Pronote détecté ! Saisissez maintenant votre code PIN à 4 chiffres.');
        setError(null);
        setErrorNeedsQrSwitch(false);
        return true;
      }
    } catch {
      // Not Pronote JSON
    }
    return false;
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setQrDetectedNotice(null);

    const loadImageElement = (blob: Blob): Promise<HTMLImageElement> =>
      new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve(img);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('Image illisible'));
        };
        img.src = url;
      });

    try {
      const source: ImageBitmap | HTMLImageElement =
        typeof createImageBitmap === 'function'
          ? await createImageBitmap(file).catch(() => loadImageElement(file))
          : await loadImageElement(file);

      const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
      const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
      const tryDecode = (maxDim: number | null) => {
        const scale = maxDim && Math.max(srcW, srcH) > maxDim ? maxDim / Math.max(srcW, srcH) : 1;
        const drawW = Math.max(1, Math.round(srcW * scale));
        const drawH = Math.max(1, Math.round(srcH * scale));
        const pad = 32;
        const canvas = document.createElement('canvas');
        canvas.width = drawW + pad * 2;
        canvas.height = drawH + pad * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(source, pad, pad, drawW, drawH);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
      };

      const code = tryDecode(null) || tryDecode(1200) || tryDecode(800);
      if ('close' in source && typeof source.close === 'function') {
        source.close();
      }
      if (!code || !applyDecodedQrText(code.data)) {
        setError(
          'Aucun QR Code Pronote valide trouvé dans cette image. Essayez une capture plus nette ou collez le JSON.'
        );
      }
    } catch {
      setError("Impossible de lire l'image sélectionnée.");
    }
  };

  const startCamera = async () => {
    setError(null);
    setQrDetectedNotice(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("La caméra n'est pas disponible sur cet appareil. Importez une capture d'écran.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        const scanCanvas = document.createElement('canvas');
        const tick = () => {
          const video = videoRef.current;
          if (!streamRef.current || !video) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            scanCanvas.width = video.videoWidth;
            scanCanvas.height = video.videoHeight;
            const ctx = scanCanvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
              const imgData = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code && applyDecodedQrText(code.data)) {
                stopCamera();
                return;
              }
            }
          }
          scanRafRef.current = requestAnimationFrame(tick);
        };
        scanRafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      stopCamera();
      setError("Accès à la caméra refusé. Utilisez « Importer une capture d’écran ».");
    }
  };

  const handleSearchSchools = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setSearchingSchools(true);
    setError(null);
    try {
      const res = await fetch('/api/pronote/search-schools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: cityQuery.trim() }),
      });
      const data = await safeReadJson<{ schools?: SchoolResult[]; error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Recherche impossible');
      setSchoolResults(data.schools || []);
      if (!data.schools || data.schools.length === 0) {
        setError('Aucun établissement Pronote trouvé pour cette ville ou ce code postal.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la recherche');
    } finally {
      setSearchingSchools(false);
    }
  };

  const handleGeolocateSchools = () => {
    if (!navigator.geolocation) {
      setError('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    setSearchingSchools(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch('/api/pronote/search-schools', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            }),
          });
          const data = await safeReadJson<{ schools?: SchoolResult[]; error?: string }>(res);
          if (!res.ok) throw new Error(data.error || 'Recherche impossible');
          setSchoolResults(data.schools || []);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Erreur de géolocalisation');
        } finally {
          setSearchingSchools(false);
        }
      },
      () => {
        setSearchingSchools(false);
        setError('Autorisation de position refusée. Saisissez votre ville ou code postal.');
      },
      { timeout: 8000 }
    );
  };

  const inspectUrl = async (targetUrl: string) => {
    setPronoteUrl(targetUrl);
    setInstanceStatus(null);
    if (!targetUrl.trim()) return;
    try {
      const res = await fetch('/api/pronote/inspect-instance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      if (res.ok) {
        const data = await safeReadJson<{
          name: string;
          hasCAS: boolean;
          casURL: string | null;
          suggestedEntId?: string | null;
        }>(res);
        setInstanceStatus({
          name: data.name,
          hasCAS: data.hasCAS,
          casURL: data.casURL,
        });
        if (data.suggestedEntId) {
          setEntId(data.suggestedEntId);
        } else if (!data.hasCAS) {
          setEntId('auto');
        }
      }
    } catch {
      // silent inspect failure
    }
  };

  const selectSchool = (school: SchoolResult) => {
    const suffix = accountKind === 7 ? 'parent.html' : accountKind === 8 ? 'professeur.html' : 'eleve.html';
    const base = school.url
      .replace(/\?.*$/, '')
      .replace(/\/(mobile\.)?(eleve|parent|professeur)\.html.*$/i, '');
    const fullUrl = `${base.replace(/\/$/, '')}/${suffix}`;
    setSchoolResults([]);
    inspectUrl(fullUrl);
  };

  const fillOfficialDemo = () => {
    setLoginMode('credentials');
    setAccountKind(6);
    setEntId('auto');
    const demoUrl = 'https://demo.index-education.net/pronote/eleve.html';
    setPronoteUrl(demoUrl);
    setUsername('demonstration');
    setPassword('pronotevs');
    setError(null);
    inspectUrl(demoUrl);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setErrorNeedsQrSwitch(false);

    try {
      const payload =
        loginMode === 'qrcode'
          ? {
              mode: 'qrcode',
              qr: qrJson.trim(),
              pin: qrPin.trim(),
            }
          : {
              mode: 'credentials',
              url: pronoteUrl.trim(),
              username: username.trim(),
              password,
              kind: accountKind,
              entId,
            };

      const res = await fetch('/api/pronote/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await safeReadJson<Record<string, any>>(res);

      if (res.status === 202 && data.requiresSecurity) {
        setSecurityChallenge(data as SecurityChallengeState);
        setLoading(false);
        return;
      }

      if (!res.ok) {
        if (data.code === 'CAS_WAF_BLOCKED' || data.code === 'CAS_UNSUPPORTED' || res.status === 502 || res.status === 504) {
          setErrorNeedsQrSwitch(true);
        }
        throw new Error(data.error || 'Connexion Pronote refusée.');
      }

      if (!data.sessionToken || !data.user || !data.activeResource || !data.instance) {
        throw new Error('Réponse de session Pronote incomplète.');
      }

      const session: SessionState = {
        sessionToken: data.sessionToken,
        offlineMode: false,
        currentWeek: Math.max(1, Number(data.currentWeek) || 1),
        instance: data.instance,
        user: data.user,
        activeResource: data.activeResource,
      };
      const usedUrl = data.refreshInfo?.url || pronoteUrl.trim();
      await saveOfflineProfile(session, usedUrl);
      if (rememberMe && data.refreshInfo?.token && data.deviceUUID) {
        await saveRefreshToken({
          url: usedUrl,
          kind: data.refreshInfo.kind ?? accountKind,
          username: data.refreshInfo.username,
          token: data.refreshInfo.token,
          deviceUUID: data.deviceUUID,
          navigatorIdentifier: data.refreshInfo.navigatorIdentifier,
        });
      } else {
        await clearRefreshToken();
      }
      onLoginSuccess(session, usedUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible de se connecter à Pronote.';
      if (/QR Code|HTTP 502|HTTP 504/i.test(msg)) {
        setErrorNeedsQrSwitch(true);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!securityChallenge) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/pronote/complete-security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: securityChallenge.challengeId,
          pin: challengePin.trim() || undefined,
          deviceName: challengeDeviceName.trim() || undefined,
          password: challengePassword || undefined,
        }),
      });
      const data = await safeReadJson<Record<string, any>>(res);
      if (!res.ok) {
        throw new Error(data.error || 'Validation de sécurité refusée.');
      }
      if (!data.sessionToken || !data.user || !data.activeResource || !data.instance) {
        throw new Error('Réponse de session Pronote incomplète.');
      }
      const session: SessionState = {
        sessionToken: data.sessionToken,
        offlineMode: false,
        currentWeek: Math.max(1, Number(data.currentWeek) || 1),
        instance: data.instance,
        user: data.user,
        activeResource: data.activeResource,
      };
      const usedUrl = data.refreshInfo?.url || pronoteUrl.trim();
      await saveOfflineProfile(session, usedUrl);
      if (rememberMe && data.refreshInfo?.token && data.deviceUUID) {
        await saveRefreshToken({
          url: usedUrl,
          kind: data.refreshInfo.kind ?? accountKind,
          username: data.refreshInfo.username,
          token: data.refreshInfo.token,
          deviceUUID: data.deviceUUID,
          navigatorIdentifier: data.refreshInfo.navigatorIdentifier,
        });
      } else {
        await clearRefreshToken();
      }
      onLoginSuccess(session, usedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de validation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="theme-canvas min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="theme-surface theme-border border-b px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="theme-accent-bg h-9 w-9 rounded-xl flex items-center justify-center font-display font-extrabold text-base shrink-0">
            P+
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            Pronote+
          </span>
        </div>

      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-8 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Real Pronote Login Form */}
        <section className="lg:col-span-7 theme-surface theme-border rounded-2xl border p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Connexion à votre espace Pronote
              </h1>
              <p className="theme-muted mt-1 text-sm">
                Connectez-vous avec les identifiants officiels de votre établissement.
              </p>
            </div>
          </div>

          {/* Offline Cache Quick Access Banner */}
          {offlineMeta && cachedCount > 0 && (
            <div className="theme-surface-alt theme-border mt-5 rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <HardDrive className="h-4 w-4 theme-accent-text shrink-0" />
                  <span className="truncate">
                    Données sauvegardées : {offlineMeta.sessionSnapshot?.user?.name || 'Élève'}
                  </span>
                </div>
                <p className="theme-muted mt-0.5 text-xs">
                  {offlineMeta.schoolName} · {cachedCount} page{cachedCount > 1 ? 's' : ''} consultable
                  {cachedCount > 1 ? 's' : ''} même sans connexion
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenOffline(offlineMeta)}
                className="theme-accent-bg rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px]"
              >
                Ouvrir hors-ligne
              </button>
            </div>
          )}

          {!isOnline && (
            <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm text-amber-700 dark:text-amber-300 flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                Aucune connexion internet détectée. Vous pouvez consulter les pages déjà sauvegardées ci-dessus.
              </span>
            </div>
          )}

          {securityChallenge ? (
            <form onSubmit={handleCompleteSecurity} className="mt-6 space-y-4">
              <div className="theme-surface-alt theme-border rounded-xl border p-4">
                <h2 className="font-semibold text-base">Vérification de sécurité Pronote</h2>
                <p className="theme-muted mt-1 text-sm">
                  Votre établissement demande une validation pour enregistrer cet appareil.
                </p>
              </div>

              {securityChallenge.shouldEnterPIN && (
                <div>
                  <label className="block text-sm font-medium mb-1.5">Code PIN Pronote (4 chiffres)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={challengePin}
                    onChange={(e) => setChallengePin(e.target.value)}
                    placeholder="1234"
                    className="theme-surface-alt theme-border w-full rounded-xl border px-3.5 py-2.5 text-sm min-h-[44px]"
                    required
                  />
                </div>
              )}

              {securityChallenge.shouldEnterSource && (
                <div>
                  <label className="block text-sm font-medium mb-1.5">Nom de cet appareil</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={challengeDeviceName}
                    onChange={(e) => setChallengeDeviceName(e.target.value)}
                    className="theme-surface-alt theme-border w-full rounded-xl border px-3.5 py-2.5 text-sm min-h-[44px]"
                    required
                  />
                </div>
              )}

              {securityChallenge.shouldCustomPassword && (
                <div>
                  <label className="block text-sm font-medium mb-1.5">Nouveau mot de passe personnalisé</label>
                  <input
                    type="password"
                    value={challengePassword}
                    onChange={(e) => setChallengePassword(e.target.value)}
                    className="theme-surface-alt theme-border w-full rounded-xl border px-3.5 py-2.5 text-sm min-h-[44px]"
                    required
                  />
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="theme-accent-bg flex-1 rounded-xl py-2.5 px-4 text-sm font-semibold min-h-[44px] flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Valider et se connecter</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSecurityChallenge(null)}
                  className="theme-surface-alt theme-border rounded-xl border px-4 py-2.5 text-sm font-medium min-h-[44px]"
                >
                  Retour
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Segmented Auth Mode Switch */}
              <div className="theme-surface-alt theme-border mt-6 grid grid-cols-2 gap-1 rounded-xl border p-1">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setLoginMode('credentials');
                    setError(null);
                    setErrorNeedsQrSwitch(false);
                  }}
                  className={`rounded-lg py-2.5 px-3 text-sm font-semibold transition-colors min-h-[44px] flex items-center justify-center gap-2 whitespace-nowrap ${
                    loginMode === 'credentials' ? 'theme-accent-bg' : 'theme-muted hover:opacity-80'
                  }`}
                >
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>Identifiants</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('qrcode');
                    setError(null);
                    setErrorNeedsQrSwitch(false);
                  }}
                  className={`rounded-lg py-2.5 px-3 text-sm font-semibold transition-colors min-h-[44px] flex items-center justify-center gap-2 whitespace-nowrap ${
                    loginMode === 'qrcode' ? 'theme-accent-bg' : 'theme-muted hover:opacity-80'
                  }`}
                >
                  <QrCode className="h-4 w-4 shrink-0" />
                  <span>QR Code (ENT)</span>
                </button>
              </div>

              {loginMode === 'credentials' ? (
                <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                  {/* Account type */}
                  <div>
                    <span className="block text-sm font-medium mb-1.5">Espace</span>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { kind: 6 as const, label: 'Élève' },
                        { kind: 7 as const, label: 'Parent' },
                        { kind: 8 as const, label: 'Professeur' },
                      ].map((item) => (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() => setAccountKind(item.kind)}
                          className={`rounded-xl border py-2 px-3 text-sm font-medium min-h-[44px] transition-colors ${
                            accountKind === item.kind
                              ? 'theme-accent-soft theme-accent-border font-semibold'
                              : 'theme-surface-alt theme-border theme-muted'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* School Finder */}
                  <div className="theme-surface-alt theme-border rounded-xl border p-3.5">
                    <label className="block text-xs font-semibold theme-muted mb-2">
                      Trouver votre établissement par ville ou code postal
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Search className="h-4 w-4 theme-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={cityQuery}
                          onChange={(e) => setCityQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSearchSchools(e);
                            }
                          }}
                          placeholder="Ex : Lyon, 75013, Bordeaux..."
                          className="theme-surface theme-border w-full rounded-xl border pl-9 pr-3 py-2 text-sm min-h-[44px]"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleSearchSchools}
                          disabled={searchingSchools}
                          className="theme-accent-bg rounded-xl px-4 py-2 text-sm font-semibold min-h-[44px] whitespace-nowrap"
                        >
                          {searchingSchools ? '...' : 'Chercher'}
                        </button>
                        <button
                          type="button"
                          onClick={handleGeolocateSchools}
                          disabled={searchingSchools}
                          title="Établissements autour de moi"
                          className="theme-surface theme-border rounded-xl border px-3 py-2 text-sm min-h-[44px] min-w-[44px] flex items-center justify-center"
                        >
                          <Compass className="h-4 w-4 theme-accent-text" />
                        </button>
                      </div>
                    </div>

                    {schoolResults.length > 0 && (
                      <div className="mt-2.5 max-h-48 overflow-y-auto divide-y theme-border rounded-xl border theme-surface">
                        {schoolResults.map((school) => (
                          <button
                            key={school.url}
                            type="button"
                            onClick={() => selectSchool(school)}
                            className="w-full text-left px-3.5 py-2.5 text-sm hover:opacity-80 flex items-center justify-between gap-2 min-h-[44px]"
                          >
                            <span className="font-medium truncate">{school.name}</span>
                            <span className="theme-muted text-xs font-mono-nums shrink-0">
                              {school.postalCode}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Direct Pronote URL */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label htmlFor="pronote-url" className="text-sm font-medium">
                        Adresse URL Pronote de l’établissement
                      </label>
                      <button
                        type="button"
                        onClick={fillOfficialDemo}
                        className="theme-accent-text text-xs font-semibold hover:underline"
                      >
                        Tester avec la démo Pronote
                      </button>
                    </div>
                    <div className="relative">
                      <School className="h-4 w-4 theme-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pronote-url"
                        type="url"
                        value={pronoteUrl}
                        onChange={(e) => setPronoteUrl(e.target.value)}
                        onBlur={() => {
                          if (pronoteUrl.trim()) inspectUrl(pronoteUrl);
                        }}
                        placeholder="https://0750001a.index-education.net/pronote/eleve.html"
                        className="theme-surface-alt theme-border w-full rounded-xl border pl-10 pr-3.5 py-2.5 text-sm min-h-[44px]"
                        required
                      />
                    </div>
                    {instanceStatus && (
                      <div className="mt-2 text-xs flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">{instanceStatus.name}</span>
                          {instanceStatus.hasCAS && (
                            <p className="text-amber-600 dark:text-amber-400 mt-0.5">
                              Portail ENT/CAS détecté : sélectionnez votre ENT ci-dessous ou laissez en automatique (si ÉduConnect bloque la connexion distante, utilisez <strong>QR Code (ENT)</strong>).
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ENT Selector (pronotepy style) */}
                  <div>
                    <label htmlFor="ent-select" className="block text-sm font-medium mb-1.5">
                      Portail ENT / Connecteur (optionnel)
                    </label>
                    <select
                      id="ent-select"
                      value={entId}
                      onChange={(e) => setEntId(e.target.value)}
                      className="theme-surface-alt theme-border w-full rounded-xl border px-3.5 py-2.5 text-sm min-h-[44px]"
                    >
                      {entList.map((ent) => (
                        <option key={ent.id} value={ent.id}>
                          {ent.region === 'Automatique' ? ent.label : `${ent.region} — ${ent.label}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Username & Password */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="pronote-user" className="block text-sm font-medium mb-1.5">
                        Identifiant Pronote ou ENT
                      </label>
                      <div className="relative">
                        <User className="h-4 w-4 theme-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="pronote-user"
                          type="text"
                          autoComplete="username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="prenom.nom"
                          className="theme-surface-alt theme-border w-full rounded-xl border pl-10 pr-3.5 py-2.5 text-sm min-h-[44px]"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="pronote-pass" className="block text-sm font-medium mb-1.5">
                        Mot de passe
                      </label>
                      <div className="relative">
                        <Lock className="h-4 w-4 theme-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="pronote-pass"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="theme-surface-alt theme-border w-full rounded-xl border pl-10 pr-11 py-2.5 text-sm min-h-[44px]"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 theme-muted"
                          aria-label={showPassword ? 'Masquer' : 'Afficher'}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--accent)]"
                    />
                    <span>Rester connecté sur cet appareil (reconnexion automatique sans mot de passe)</span>
                  </label>

                  {error && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-600 dark:text-red-400 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{error}</span>
                      </div>
                      {errorNeedsQrSwitch && (
                        <button
                          type="button"
                          onClick={() => {
                            setLoginMode('qrcode');
                            setError(null);
                            setErrorNeedsQrSwitch(false);
                          }}
                          className="theme-accent-bg inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold min-h-[36px]"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>Ouvrir l’onglet QR Code (capture d’écran / caméra)</span>
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !isOnline}
                    className="theme-accent-bg w-full rounded-xl py-3 px-4 text-sm font-semibold min-h-[48px] flex items-center justify-center gap-2 transition-transform active:scale-[0.99] disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Connexion à Pronote en cours...</span>
                      </>
                    ) : (
                      <span>Se connecter à Pronote</span>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                  <div className="theme-surface-alt theme-border rounded-xl border p-4 text-sm space-y-1.5">
                    <p className="font-semibold">Connexion rapide ENT / ÉduConnect via QR Code :</p>
                    <p className="theme-muted text-xs leading-relaxed">
                      1. Ouvrez votre Pronote habituel via votre ENT dans un navigateur.
                      <br />
                      2. Cliquez sur l’icône <strong>QR Code</strong> (en haut à côté de votre nom), choisissez un code à 4 chiffres, puis prenez une capture d’écran ou scannez-le ci-dessous.
                    </p>
                  </div>

                  {/* Camera / Screenshot quick import */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleQrImageUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5 text-sm font-semibold min-h-[44px] flex items-center justify-center gap-2 hover:opacity-90"
                    >
                      <ImageUp className="h-4 w-4 theme-accent-text shrink-0" />
                      <span>Importer une capture</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => (cameraActive ? stopCamera() : startCamera())}
                      className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5 text-sm font-semibold min-h-[44px] flex items-center justify-center gap-2 hover:opacity-90"
                    >
                      {cameraActive ? (
                        <>
                          <X className="h-4 w-4 text-red-500 shrink-0" />
                          <span>Fermer la caméra</span>
                        </>
                      ) : (
                        <>
                          <Camera className="h-4 w-4 theme-accent-text shrink-0" />
                          <span>Scanner avec caméra</span>
                        </>
                      )}
                    </button>
                  </div>

                  {cameraActive && (
                    <div className="theme-surface-alt theme-border relative overflow-hidden rounded-xl border">
                      <video ref={videoRef} playsInline muted className="w-full max-h-64 object-cover" />
                    </div>
                  )}

                  {qrDetectedNotice && (
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{qrDetectedNotice}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium mb-1.5">Contenu JSON du QR Code Pronote</label>
                    <textarea
                      rows={3}
                      value={qrJson}
                      onChange={(e) => setQrJson(e.target.value)}
                      placeholder='Rempli automatiquement après import/scan, ou collez {"jeton":"...","login":"...","url":"..."}'
                      className="theme-surface-alt theme-border w-full rounded-xl border p-3 text-xs font-mono-nums"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5">Code de confirmation (4 chiffres)</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={qrPin}
                      onChange={(e) => setQrPin(e.target.value)}
                      placeholder="1234"
                      className="theme-surface-alt theme-border w-full max-w-[180px] rounded-xl border px-3.5 py-2.5 text-sm font-mono-nums min-h-[44px]"
                      required
                    />
                  </div>

                  <label className="flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--accent)]"
                    />
                    <span>Rester connecté sur cet appareil (reconnexion automatique)</span>
                  </label>

                  {error && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-600 dark:text-red-400 flex items-start gap-2.5">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !isOnline}
                    className="theme-accent-bg w-full rounded-xl py-3 px-4 text-sm font-semibold min-h-[48px] flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Connexion par QR Code...</span>
                      </>
                    ) : (
                      <span>Valider le QR Code</span>
                    )}
                  </button>
                </form>
              )}
            </>
          )}
        </section>

        {/* Right Column: Pronote+ Features Overview */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="theme-surface theme-border rounded-2xl border p-6">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 theme-accent-text" />
              <h2 className="font-display text-lg font-bold">Tout Pronote, en mieux</h2>
            </div>
            <ul className="mt-4 space-y-3.5 text-sm">
              <li className="flex items-start gap-3">
                <span className="theme-accent-soft h-6 w-6 rounded-lg flex items-center justify-center font-mono-nums text-xs font-bold shrink-0 mt-0.5">
                  01
                </span>
                <div>
                  <p className="font-semibold">Vraies données Pronote en direct</p>
                  <p className="theme-muted text-xs mt-0.5">
                    Emploi du temps, cahier de textes, moyennes, vie scolaire, messagerie et menus de la cantine synchronisés avec votre établissement.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="theme-accent-soft h-6 w-6 rounded-lg flex items-center justify-center font-mono-nums text-xs font-bold shrink-0 mt-0.5">
                  02
                </span>
                <div>
                  <p className="font-semibold">Thèmes préfaits &amp; couleurs sur mesure</p>
                  <p className="theme-muted text-xs mt-0.5">
                    Passez de Pronote Classique aux thèmes Noël d’Hiver, Néon Cyber, Océan Boréal ou Cerisier, et choisissez n’importe quelle couleur d’accentuation.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="theme-accent-soft h-6 w-6 rounded-lg flex items-center justify-center font-mono-nums text-xs font-bold shrink-0 mt-0.5">
                  03
                </span>
                <div>
                  <p className="font-semibold">Consultation hors-ligne &amp; prêt pour APK</p>
                  <p className="theme-muted text-xs mt-0.5">
                    Chaque page consultée est sauvegardée localement sur votre appareil pour être relue dans le bus, au lycée ou sans réseau.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </aside>
      </main>
    </div>
  );
};
