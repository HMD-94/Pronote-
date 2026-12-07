import './server-tz.ts';
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  AccessDeniedError,
  AccountDisabledError,
  AccountKind,
  AuthenticateError,
  BadCredentialsError,
  BusyPageError,
  DoubleAuthMode,
  RateLimitedError,
  SecurityError,
  SessionExpiredError,
  SuspendedIPError,
  TabLocation,
  account,
  assignmentsFromWeek,
  assignmentStatus,
  cleanURL,
  clearPresenceInterval,
  createSessionHandle,
  discussionMessages,
  discussionRead,
  discussionSendMessage,
  discussions,
  evaluations,
  finishLoginManually,
  frequency,
  geolocation,
  gradebook,
  gradesOverview,
  instance,
  loginCredentials,
  loginQrCode,
  loginToken,
  menus,
  news,
  newsInformationAcknowledge,
  newsRead,
  notebook,
  parseTimetable,
  resource as fetchResource,
  resourcesFromWeek,
  securityCheckPIN,
  securitySave,
  startPresenceInterval,
  timetableFromWeek,
  translateToWeekNumber,
  use,
} from 'pawnote';
import type {
  Discussion,
  NewsInformation,
  NewsSurvey,
  Period,
  RefreshInformation,
  SessionHandle,
  Timetable,
} from 'pawnote';
import { defaultFetcher } from '@literate.ink/utilities';
import type { Fetcher } from '@literate.ink/utilities';
import {
  ENT_PROVIDERS,
  attemptCasEntLogin,
  inferEntIdFromCasUrl,
} from './server-cas.ts';

const pronoteCompatFetcher: Fetcher = async (req) => {
  const res = await defaultFetcher(req);
  if (
    req.url.pathname.includes('/appelfonction/') &&
    typeof res.content === 'string' &&
    /^\s*</.test(res.content)
  ) {
    throw new Error(
      'Le serveur Pronote ou son portail ENT a renvoyé une page HTML au lieu des données attendues (blocage temporaire ou session ENT invalide).'
    );
  }
  if (res.content && res.content.includes('Start') && res.content.includes(');}')) {
    res.content = res.content.replace(/\r/g, '').replace(/\);\s*\}\s*catch/g, ')}catch');
  }
  return res;
};

function md5Buffer(buf: Buffer): Buffer {
  return crypto.createHash('md5').update(buf).digest();
}

function aesEncryptPronoteHex(plainBuf: Buffer, keyLatin1: string, ivLatin1: string): string {
  const key = md5Buffer(Buffer.from(keyLatin1, 'latin1'));
  const iv = ivLatin1.length ? md5Buffer(Buffer.from(ivLatin1, 'latin1')) : Buffer.alloc(16, 0);
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  return Buffer.concat([cipher.update(plainBuf), cipher.final()]).toString('hex').toUpperCase();
}

function aesDecryptPronoteBuf(hexStr: string, keyLatin1: string, ivLatin1: string): Buffer {
  const key = md5Buffer(Buffer.from(keyLatin1, 'latin1'));
  const iv = ivLatin1.length ? md5Buffer(Buffer.from(ivLatin1, 'latin1')) : Buffer.alloc(16, 0);
  const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
  return Buffer.concat([decipher.update(Buffer.from(hexStr, 'hex')), decipher.final()]);
}

function createPronoteLoginFetcher(
  getSession: () => SessionHandle | null,
  initialUsername: string,
  secret: string,
  isCasToken = false,
  extraCookies = ''
): Fetcher {
  let casKeys: { pawnoteKey: string; entKey: string } | null = null;
  let currentUsername = initialUsername;
  let currentSecret = secret;
  let currentIsCas = isCasToken;
  let pendingNextUsername = initialUsername;

  const decodeSecurePayload = (session: SessionHandle, raw: unknown): any => {
    if (typeof raw !== 'string') return raw;
    let decBuf = aesDecryptPronoteBuf(raw, session.information.aesKey, session.information.aesIV);
    if (!session.information.skipCompression) {
      decBuf = zlib.inflateRawSync(decBuf);
    }
    return JSON.parse(decBuf.toString('utf8'));
  };

  const encodeSecurePayload = (session: SessionHandle, obj: unknown): unknown => {
    if (session.information.skipEncryption) return obj;
    let outBuf = Buffer.from(JSON.stringify(obj), 'utf8');
    if (!session.information.skipCompression) {
      outBuf = zlib.deflateRawSync(outBuf);
    }
    return aesEncryptPronoteHex(outBuf, session.information.aesKey, session.information.aesIV);
  };

  return async (req) => {
    const session = getSession();
    let effectiveReq = req;

    if (extraCookies) {
      const headers = new Headers(req.headers);
      const existingCookie = headers.get('cookie');
      headers.set('cookie', existingCookie ? `${existingCookie}; ${extraCookies}` : extraCookies);
      effectiveReq = { ...effectiveReq, headers };
    }

    if (session && req.url.pathname.includes('/appelfonction/') && req.content) {
      try {
        const reqParsed = JSON.parse(req.content) as Record<string, any>;
        const reqName = reqParsed.id ?? reqParsed.nom;
        const reqSecKey = reqParsed.dataSec !== undefined ? 'dataSec' : 'donneesSec';

        if (reqName === 'Identification' && reqParsed[reqSecKey]) {
          const dataObj = session.information.skipEncryption
            ? reqParsed[reqSecKey]
            : decodeSecurePayload(session, reqParsed[reqSecKey]);
          const inner = dataObj?.data ?? dataObj?.donnees;
          if (inner && typeof inner === 'object') {
            if (typeof inner.identifiant === 'string' && inner.identifiant.length > 0) {
              currentUsername = inner.identifiant;
              pendingNextUsername = inner.identifiant;
            }
            if (currentIsCas) {
              inner.pourENT = true;
              reqParsed[reqSecKey] = encodeSecurePayload(session, dataObj);
              effectiveReq = { ...effectiveReq, content: JSON.stringify(reqParsed) };
            }
          }
        } else if (
          currentIsCas &&
          casKeys &&
          reqName === 'Authentification' &&
          reqParsed[reqSecKey]
        ) {
          const dataObj = session.information.skipEncryption
            ? reqParsed[reqSecKey]
            : decodeSecurePayload(session, reqParsed[reqSecKey]);
          const inner = dataObj?.data ?? dataObj?.donnees;
          if (inner && typeof inner.challenge === 'string' && inner.challenge.length > 0) {
            const plainChallenge = aesDecryptPronoteBuf(
              inner.challenge,
              casKeys.pawnoteKey,
              session.information.aesIV
            );
            inner.challenge = aesEncryptPronoteHex(
              plainChallenge,
              casKeys.entKey,
              session.information.aesIV
            );
            reqParsed[reqSecKey] = encodeSecurePayload(session, dataObj);
            effectiveReq = { ...effectiveReq, content: JSON.stringify(reqParsed) };
          }
        }
      } catch {
        effectiveReq = req;
      }
    }

    const res = await pronoteCompatFetcher(effectiveReq);
    if (session && req.url.pathname.includes('/appelfonction/') && res.content) {
      try {
        const parsed = JSON.parse(res.content) as Record<string, any>;
        const reqId = parsed.id ?? parsed.nom;
        const secureKey = parsed.dataSec !== undefined ? 'dataSec' : 'donneesSec';

        if (reqId === 'Identification' && parsed[secureKey]) {
          const dataObj = decodeSecurePayload(session, parsed[secureKey]);
          const inner = dataObj?.data ?? dataObj?.donnees;
          if (typeof inner?.login === 'string' && inner.login.length > 0) {
            pendingNextUsername = inner.login;
          }
          if (inner && typeof inner.challenge === 'string' && inner.challenge.length > 0) {
            const uname = inner.modeCompLog === 1 ? currentUsername.toLowerCase() : currentUsername;
            const pwd = inner.modeCompMdp === 1 ? currentSecret.toLowerCase() : currentSecret;
            const mdpHash = crypto
              .createHash('sha256')
              .update(inner.alea || '', 'utf8')
              .update(pwd, 'utf8')
              .digest('hex')
              .toUpperCase();
            const pawnoteKey = uname + mdpHash;

            const entMdpHash = currentIsCas
              ? crypto
                  .createHash('sha256')
                  .update(inner.alea || '', 'utf8')
                  .update(currentSecret, 'utf8')
                  .digest('hex')
                  .toUpperCase()
              : mdpHash;
            const entKey = currentIsCas ? entMdpHash : pawnoteKey;

            if (currentIsCas) {
              casKeys = { pawnoteKey, entKey };
            }

            const majorVersion = session.instance?.version?.[0] ?? 2026;
            let legacyDecrypted: string | null = null;
            if (majorVersion < 2026) {
              try {
                const dec = aesDecryptPronoteBuf(
                  inner.challenge,
                  entKey,
                  session.information.aesIV
                ).toString('utf8');
                if (dec.length > 0 && !/[\u0000-\u001F\uFFFD]/.test(dec)) {
                  legacyDecrypted = dec;
                }
              } catch {
                legacyDecrypted = null;
              }
            }

            if (legacyDecrypted !== null) {
              if (currentIsCas) {
                inner.challenge = aesEncryptPronoteHex(
                  Buffer.from(legacyDecrypted, 'utf8'),
                  pawnoteKey,
                  session.information.aesIV
                );
                parsed[secureKey] = encodeSecurePayload(session, dataObj);
                res.content = JSON.stringify(parsed);
              }
            } else {
              // Pronote 2026+ expects direct AES encryption of the server challenge
              const padded = inner.challenge
                .split('')
                .map((ch: string) => `${ch}x`)
                .join('');
              inner.challenge = aesEncryptPronoteHex(
                Buffer.from(padded, 'utf8'),
                pawnoteKey,
                session.information.aesIV
              );
              parsed[secureKey] = encodeSecurePayload(session, dataObj);
              res.content = JSON.stringify(parsed);
            }
          }
        } else if (reqId === 'Authentification' && parsed[secureKey]) {
          const dataObj = decodeSecurePayload(session, parsed[secureKey]);
          const inner = dataObj?.data ?? dataObj?.donnees;
          let modified = false;
          if (currentIsCas && casKeys && typeof inner?.cle === 'string' && inner.cle.length > 0) {
            const plainCle = aesDecryptPronoteBuf(inner.cle, casKeys.entKey, session.information.aesIV);
            inner.cle = aesEncryptPronoteHex(plainCle, casKeys.pawnoteKey, session.information.aesIV);
            modified = true;
          }
          if (
            inner?.actionsDoubleAuth &&
            typeof inner?.jetonConnexionAppliMobile === 'string' &&
            inner.jetonConnexionAppliMobile.length > 0
          ) {
            currentUsername = pendingNextUsername || currentUsername;
            currentSecret = inner.jetonConnexionAppliMobile;
            currentIsCas = false;
            casKeys = null;
          }
          if (modified) {
            parsed[secureKey] = encodeSecurePayload(session, dataObj);
            res.content = JSON.stringify(parsed);
          }
        }
      } catch {
        // Leave original response untouched on parse fallback
      }
    }
    return res;
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

interface StoredSession {
  id: string;
  session: SessionHandle;
  refreshInfo: RefreshInformation;
  deviceUUID: string;
  lastActivity: number;
  cachedDiscussions: Discussion[];
  cachedNews: Array<NewsInformation | NewsSurvey>;
}

interface PendingSecurityChallenge {
  id: string;
  session: SessionHandle;
  security: SecurityError;
  deviceUUID: string;
  createdAt: number;
}

const activeSessions = new Map<string, StoredSession>();
const pendingChallenges = new Map<string, PendingSecurityChallenge>();

setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of activeSessions.entries()) {
    if (now - entry.lastActivity > SESSION_TTL_MS) {
      try {
        clearPresenceInterval(entry.session);
      } catch {
        // Ignore cleanup errors
      }
      activeSessions.delete(id);
    }
  }
  for (const [id, challenge] of pendingChallenges.entries()) {
    if (now - challenge.createdAt > 10 * 60 * 1000) {
      pendingChallenges.delete(id);
    }
  }
}, 5 * 60 * 1000).unref();

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  } else if (ipVersion === 6) {
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
  }

  return false;
}

function validatePublicPronoteUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error("Veuillez saisir l'adresse URL de votre établissement Pronote.");
  }

  let candidate = rawUrl.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("L'adresse URL Pronote saisie est invalide.");
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error("Le protocole de l'URL doit être HTTPS ou HTTP.");
  }

  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error("Adresse réseau locale ou non autorisée.");
  }

  return cleanURL(parsed.toString());
}

function mapPronoteError(err: unknown): { status: number; message: string; code: string } {
  if (err instanceof BadCredentialsError) {
    return {
      status: 401,
      code: 'BAD_CREDENTIALS',
      message: 'Identifiant ou mot de passe incorrect.',
    };
  }
  if (err instanceof AccountDisabledError) {
    return {
      status: 403,
      code: 'ACCOUNT_DISABLED',
      message: 'Ce compte Pronote est désactivé.',
    };
  }
  if (err instanceof AccessDeniedError) {
    return {
      status: 403,
      code: 'ACCESS_DENIED',
      message: 'Accès refusé par le serveur Pronote.',
    };
  }
  if (err instanceof SuspendedIPError) {
    return {
      status: 429,
      code: 'SUSPENDED_IP',
      message: "Trop de tentatives. L'adresse est temporairement bloquée par Pronote.",
    };
  }
  if (err instanceof RateLimitedError) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Pronote limite temporairement les requêtes. Réessayez dans un instant.',
    };
  }
  if (err instanceof SessionExpiredError) {
    return {
      status: 401,
      code: 'SESSION_EXPIRED',
      message: 'Votre session Pronote a expiré. Veuillez vous reconnecter.',
    };
  }
  if (err instanceof BusyPageError) {
    return {
      status: 503,
      code: 'BUSY_PAGE',
      message: 'Le serveur Pronote de votre établissement est actuellement surchargé.',
    };
  }
  if (err instanceof AuthenticateError) {
    return {
      status: 401,
      code: 'AUTHENTICATE_ERROR',
      message: err.message || 'Échec de l’authentification Pronote.',
    };
  }
  if (err instanceof SyntaxError && /JSON|Unexpected token/i.test(err.message)) {
    return {
      status: 502,
      code: 'UPSTREAM_HTML_ERROR',
      message:
        'Le serveur Pronote ou ENT a renvoyé une page HTML au lieu d’une réponse JSON (portail bloqué ou temporairement indisponible). Essayez avec l’onglet « QR Code (ENT) ».',
    };
  }
  if (err instanceof Error) {
    return {
      status: 400,
      code: 'PRONOTE_ERROR',
      message: err.message || 'Erreur de communication avec Pronote.',
    };
  }
  return {
    status: 500,
    code: 'UNKNOWN_ERROR',
    message: 'Erreur inattendue lors de la connexion à Pronote.',
  };
}

function serializeUserSession(stored: StoredSession) {
  const { session, refreshInfo, id, deviceUUID } = stored;
  const activeRes = session.userResource || session.user?.resources?.[0];
  const tabsRecord: Record<string, { location: number; periods: Period[]; defaultPeriod?: Period }> = {};
  if (activeRes?.tabs) {
    for (const [loc, tab] of activeRes.tabs.entries()) {
      tabsRecord[String(loc)] = {
        location: tab.location,
        periods: Array.isArray(tab.periods) ? tab.periods : [],
        defaultPeriod: tab.defaultPeriod,
      };
    }
  }

  const freqRecord: Record<string, { label: string; fortnight: number }> = {};
  if (session.instance?.weekFrequencies) {
    for (const [wk, freq] of session.instance.weekFrequencies.entries()) {
      freqRecord[String(wk)] = freq;
    }
  }

  const rawWeek = session.instance?.firstMonday
    ? translateToWeekNumber(new Date(), session.instance.firstMonday)
    : 1;
  const currentWeek = Number.isFinite(rawWeek) && rawWeek >= 1 ? rawWeek : 1;

  return {
    sessionToken: id,
    deviceUUID,
    refreshInfo,
    currentWeek,
    instance: {
      firstMonday: session.instance?.firstMonday || new Date(),
      firstDate: session.instance?.firstDate || new Date(),
      lastDate: session.instance?.lastDate || new Date(),
      nextBusinessDay: session.instance?.nextBusinessDay || new Date(),
      version: Array.isArray(session.instance?.version) ? session.instance.version : [],
      periods: Array.isArray(session.instance?.periods) ? session.instance.periods : [],
      holidays: Array.isArray(session.instance?.holidays) ? session.instance.holidays : [],
      weekFrequencies: freqRecord,
      blocksPerDay: session.instance?.blocksPerDay || 10,
    },
    user: {
      id: session.user?.id || activeRes?.id || 'user',
      kind: session.user?.kind ?? activeRes?.kind ?? 6,
      name: session.user?.name || activeRes?.name || 'Élève',
      authorizations: session.user?.authorizations,
      resources: Array.isArray(session.user?.resources)
        ? session.user.resources.map((r, index) => ({
            index,
            id: r.id,
            kind: r.kind,
            name: r.name || 'Élève',
            className: r.className,
            establishmentName: r.establishmentName || '',
            isDelegate: r.isDelegate,
            isMemberCA: r.isMemberCA,
          }))
        : [],
    },
    activeResource: {
      id: activeRes?.id || session.user?.id || 'default',
      name: activeRes?.name || session.user?.name || 'Élève',
      className: activeRes?.className,
      establishmentName: activeRes?.establishmentName || '',
      tabs: tabsRecord,
    },
  };
}

function getPeriodForTab(session: SessionHandle, tabLoc: TabLocation, periodId?: string): Period | undefined {
  const tab = session.userResource?.tabs?.get(tabLoc);
  const periods = tab?.periods?.length ? tab.periods : session.instance?.periods || [];
  if (periodId) {
    const matched = periods.find((p) => p.id === periodId || p.name === periodId);
    if (matched) return matched;
  }
  return tab?.defaultPeriod || periods[0];
}

interface AuthenticatedRequest extends Request {
  pronoteSession?: StoredSession;
}

function requirePronoteSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.', code: 'NO_TOKEN' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const stored = activeSessions.get(token);
  if (!stored) {
    res.status(401).json({ error: 'Session expirée ou introuvable.', code: 'SESSION_EXPIRED' });
    return;
  }
  stored.lastActivity = Date.now();
  req.pronoteSession = stored;
  next();
}

function getValidatedWeekNumber(rawWeek: unknown, session: SessionHandle): number {
  const parsed = typeof rawWeek === 'string' ? Number.parseInt(rawWeek, 10) : Number(rawWeek);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 60) {
    return parsed;
  }
  return Math.max(1, translateToWeekNumber(new Date(), session.instance.firstMonday));
}

async function fetchTimetableBundle(session: SessionHandle, weekNumber: number) {
  const tt: Timetable = await timetableFromWeek(session, weekNumber);
  parseTimetable(session, tt, {
    withCanceledClasses: true,
    withPlannedClasses: true,
    withSuperposedCanceledClasses: false,
  });
  const freq = frequency(session, weekNumber);
  return {
    weekNumber,
    frequency: freq || null,
    classes: tt.classes,
    withCanceledClasses: tt.withCanceledClasses,
  };
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  // CORS : permet d'utiliser l'interface HTML autonome depuis un autre domaine / fichier local
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use('/api/ai', express.json({ limit: '20mb' }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Search nearby Pronote instances by city/postal code or coordinates
  app.post('/api/pronote/search-schools', async (req: Request, res: Response) => {
    try {
      const { query, latitude, longitude } = req.body ?? {};
      let lat = typeof latitude === 'number' ? latitude : null;
      let lon = typeof longitude === 'number' ? longitude : null;

      if ((lat === null || lon === null) && typeof query === 'string' && query.trim()) {
        const searchQ = query.trim().slice(0, 100);
        const geoUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
          searchQ
        )}&countrycodes=fr,be,ch,lu,ma,tn,sn,ci&format=json&limit=3`;
        const geoResp = await fetch(geoUrl, {
          headers: {
            'User-Agent': 'PronotePlusApp/1.0',
            Accept: 'application/json',
          },
        });
        if (!geoResp.ok) {
          res.status(502).json({ error: 'Impossible de localiser la ville ou le code postal.' });
          return;
        }
        const geoText = await geoResp.text();
        let geoData: Array<{ lat: string; lon: string }> = [];
        try {
          geoData = JSON.parse(geoText) as Array<{ lat: string; lon: string }>;
        } catch {
          res.status(502).json({ error: 'Le service de géolocalisation a renvoyé une réponse invalide.' });
          return;
        }
        if (!Array.isArray(geoData) || geoData.length === 0) {
          res.json({ schools: [] });
          return;
        }
        lat = Number.parseFloat(geoData[0].lat);
        lon = Number.parseFloat(geoData[0].lon);
      }

      if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
        res.status(400).json({ error: 'Veuillez saisir une ville, un code postal ou autoriser la position.' });
        return;
      }

      const rawSchools = await geolocation({ latitude: lat, longitude: lon });
      const seenUrls = new Set<string>();
      const uniqueSchools = rawSchools.filter((s) => {
        if (seenUrls.has(s.url)) return false;
        seenUrls.add(s.url);
        return true;
      });
      res.json({
        schools: uniqueSchools.slice(0, 30).map((s) => ({
          name: s.name,
          url: s.url,
          postalCode: s.postalCode,
          distance: Math.round(s.distance),
        })),
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // List supported pronotepy.ent connectors
  app.get('/api/pronote/ents', (_req: Request, res: Response) => {
    res.json({ ents: ENT_PROVIDERS });
  });

  // Inspect an instance URL before login
  app.post('/api/pronote/inspect-instance', async (req: Request, res: Response) => {
    try {
      const cleaned = validatePublicPronoteUrl(req.body?.url);
      const info = await instance(cleaned, pronoteCompatFetcher);
      res.json({
        url: cleaned,
        name: info.name,
        version: info.version,
        hasCAS: Boolean(info.casURL || info.casToken),
        casURL: info.casURL || null,
        suggestedEntId: inferEntIdFromCasUrl(info.casURL),
        accounts: info.accounts,
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Login (credentials, QR Code, or refresh token)
  // Un jeton Pronote ne sert qu'une fois. Si le serveur l'a consommé mais que l'appli a été fermée
  // avant de recevoir le nouveau, on retrouve le jeton de remplacement ici (mémoire du serveur).
  const tokenSuccessors = new Map<string, { token: string; navigatorIdentifier?: string; at: number }>();
  const tokenHash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
  const resolveTokenSuccessor = (token: string) => {
    let current = { token, navigatorIdentifier: undefined as string | undefined };
    for (let i = 0; i < 6; i++) {
      const next = tokenSuccessors.get(tokenHash(current.token));
      if (!next || Date.now() - next.at > 14 * 24 * 3600 * 1000) break;
      current = { token: next.token, navigatorIdentifier: next.navigatorIdentifier };
    }
    return current;
  };

  app.post('/api/pronote/login', async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const mode = body.mode || 'credentials';
      const deviceUUID =
        typeof body.deviceUUID === 'string' && body.deviceUUID.length >= 8
          ? body.deviceUUID.slice(0, 64)
          : crypto.randomUUID();

      let session: SessionHandle | null = null;
      let refreshInfo: RefreshInformation;
      let submittedToken: string | null = null;

      const handleSecurityChallenge = (targetSession: SessionHandle, err: SecurityError) => {
        const challengeId = crypto.randomBytes(24).toString('hex');
        pendingChallenges.set(challengeId, {
          id: challengeId,
          session: targetSession,
          security: err,
          deviceUUID,
          createdAt: Date.now(),
        });
        res.status(202).json({
          requiresSecurity: true,
          challengeId,
          shouldCustomPassword: err.handle.shouldCustomPassword,
          shouldCustomDoubleAuth: err.handle.shouldCustomDoubleAuth,
          shouldEnterPIN: err.handle.shouldEnterPIN,
          shouldEnterSource: err.handle.shouldEnterSource,
          availableSecurityModes: err.handle.availableSecurityModes,
          defaultSecurityMode: err.handle.defaultSecurityMode,
        });
      };

      if (mode === 'qrcode') {
        const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
        if (!/^\d{4}$/.test(pin)) {
          res.status(400).json({ error: 'Le code PIN du QR Code doit contenir 4 chiffres.' });
          return;
        }
        let qrObj = body.qr;
        if (typeof qrObj === 'string') {
          try {
            qrObj = JSON.parse(qrObj);
          } catch {
            res.status(400).json({ error: 'Le contenu du QR Code est invalide (JSON attendu).' });
            return;
          }
        }
        if (!qrObj || typeof qrObj.url !== 'string' || typeof qrObj.jeton !== 'string' || typeof qrObj.login !== 'string') {
          res.status(400).json({ error: 'QR Code Pronote incomplet (url, jeton et login requis).' });
          return;
        }
        validatePublicPronoteUrl(qrObj.url);
        let qrUsername = '';
        let qrToken = '';
        try {
          qrUsername = aesDecryptPronoteBuf(qrObj.login, pin, '').toString('utf8');
          qrToken = aesDecryptPronoteBuf(qrObj.jeton, pin, '').toString('utf8');
        } catch {
          res.status(401).json({ error: 'Code PIN du QR Code incorrect ou QR Code invalide.' });
          return;
        }
        session = createSessionHandle(createPronoteLoginFetcher(() => session, qrUsername, qrToken));
        try {
          refreshInfo = await loginQrCode(session, {
            deviceUUID,
            pin,
            qr: qrObj,
          });
        } catch (qrErr) {
          if (qrErr instanceof SecurityError) {
            handleSecurityChallenge(session, qrErr);
            return;
          }
          if (qrErr instanceof BadCredentialsError) {
            res.status(401).json({
              code: 'QR_EXPIRED_OR_INVALID_PIN',
              error:
                'Ce QR Code a expiré (valable 10 minutes après création dans Pronote) ou le code à 4 chiffres ne correspond pas. Générez un nouveau QR Code dans Pronote et réessayez.',
            });
            return;
          }
          throw qrErr;
        }
      } else if (mode === 'token') {
        const cleanedUrl = validatePublicPronoteUrl(body.url);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const token = typeof body.token === 'string' ? body.token.trim() : '';
        const kind = Number(body.kind) === AccountKind.PARENT
          ? AccountKind.PARENT
          : Number(body.kind) === AccountKind.TEACHER
          ? AccountKind.TEACHER
          : AccountKind.STUDENT;
        if (!username || !token) {
          res.status(400).json({ error: 'Jeton ou identifiant manquant.' });
          return;
        }
        const resolved = resolveTokenSuccessor(token);
        submittedToken = token;
        session = createSessionHandle(createPronoteLoginFetcher(() => session, username, resolved.token));
        try {
          refreshInfo = await loginToken(session, {
            url: cleanedUrl,
            kind,
            username,
            token: resolved.token,
            deviceUUID,
            navigatorIdentifier:
              resolved.navigatorIdentifier ||
              (typeof body.navigatorIdentifier === 'string' ? body.navigatorIdentifier : undefined),
          });
        } catch (tokErr) {
          if (tokErr instanceof SecurityError) {
            handleSecurityChallenge(session, tokErr);
            return;
          }
          throw tokErr;
        }
      } else {
        const cleanedUrl = validatePublicPronoteUrl(body.url);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const entId = typeof body.entId === 'string' && body.entId.trim() ? body.entId.trim() : 'auto';
        const kind =
          Number(body.kind) === AccountKind.PARENT
            ? AccountKind.PARENT
            : Number(body.kind) === AccountKind.TEACHER
            ? AccountKind.TEACHER
            : AccountKind.STUDENT;
        const space: 'eleve' | 'parent' | 'professeur' =
          kind === AccountKind.PARENT ? 'parent' : kind === AccountKind.TEACHER ? 'professeur' : 'eleve';

        if (!username || !password) {
          res.status(400).json({ error: 'Identifiant et mot de passe requis.' });
          return;
        }

        const runCasHandshake = async (
          selectedEnt: string
        ): Promise<{ casSession: SessionHandle; casRefreshInfo: RefreshInformation } | null> => {
          const casResult = await attemptCasEntLogin(
            cleanedUrl,
            space,
            username,
            password,
            selectedEnt
          );
          if (casResult.ok) {
            let casSession: SessionHandle | null = null;
            casSession = createSessionHandle(
              createPronoteLoginFetcher(
                () => casSession,
                casResult.casUser,
                casResult.casSecret,
                true,
                casResult.cookiesHeader
              )
            );
            try {
              const casRefreshInfo = await loginCredentials(casSession, {
                url: cleanedUrl,
                kind,
                username: casResult.casUser,
                password: casResult.casSecret,
                deviceUUID,
              });
              return { casSession, casRefreshInfo };
            } catch (casErr) {
              if (casErr instanceof SecurityError) {
                handleSecurityChallenge(casSession, casErr);
                return null;
              }
              throw casErr;
            }
          } else if (casResult.reason === 'ENT_BAD_CREDENTIALS') {
            res.status(401).json({
              code: 'ENT_BAD_CREDENTIALS',
              hasCAS: true,
              error:
                'Identifiant ou mot de passe ENT incorrect. Vérifiez votre identifiant/mot de passe ENT (ou utilisez le QR Code si votre académie passe par ÉduConnect).',
            });
            return null;
          } else if (casResult.reason === 'WAF_BLOCKED') {
            res.status(403).json({
              code: 'CAS_WAF_BLOCKED',
              hasCAS: true,
              error:
                'Le portail ENT/ÉduConnect de votre établissement bloque les serveurs cloud à distance. Deux solutions fonctionnent avec Pawnote : 1) utilisez l’onglet « QR Code (ENT) » (capture d’écran une seule fois), ou 2) créez un mot de passe Pronote direct dans votre Pronote (« Mon compte → Sécurité ») puis choisissez « Identifiants Pronote directs ».',
            });
            return null;
          } else {
            res.status(401).json({
              code: 'CAS_UNSUPPORTED',
              hasCAS: true,
              error:
                'Ce portail ENT n’a pas pu finaliser la connexion automatique. Essayez de sélectionner votre ENT exact dans la liste ou utilisez l’onglet « QR Code (ENT) ».',
            });
            return null;
          }
        };

        // Explicit ENT selected -> bypass direct Pronote password attempt
        if (entId !== 'auto' && entId !== 'direct') {
          const casDone = await runCasHandshake(entId);
          if (!casDone) return;
          session = casDone.casSession;
          refreshInfo = casDone.casRefreshInfo;
        } else {
          session = createSessionHandle(createPronoteLoginFetcher(() => session, username, password));
          try {
            refreshInfo = await loginCredentials(session, {
              url: cleanedUrl,
              kind,
              username,
              password,
              deviceUUID,
            });
          } catch (loginErr) {
            if (loginErr instanceof SecurityError) {
              handleSecurityChallenge(session, loginErr);
              return;
            }
            if (entId === 'direct') {
              throw loginErr;
            }
            const inst = await instance(cleanedUrl, pronoteCompatFetcher).catch(() => null);
            if (inst?.casURL || inst?.casToken) {
              const inferred = inferEntIdFromCasUrl(inst.casURL) || 'auto';
              const casDone = await runCasHandshake(inferred);
              if (!casDone) return;
              session = casDone.casSession;
              refreshInfo = casDone.casRefreshInfo;
            } else {
              throw loginErr;
            }
          }
        }
      }

      if (submittedToken && refreshInfo?.token) {
        if (tokenSuccessors.size > 500) tokenSuccessors.clear();
        tokenSuccessors.set(tokenHash(submittedToken), {
          token: refreshInfo.token,
          navigatorIdentifier: refreshInfo.navigatorIdentifier,
          at: Date.now(),
        });
      }

      startPresenceInterval(session);
      const sessionToken = crypto.randomBytes(32).toString('hex');
      const stored: StoredSession = {
        id: sessionToken,
        session,
        refreshInfo,
        deviceUUID,
        lastActivity: Date.now(),
        cachedDiscussions: [],
        cachedNews: [],
      };
      activeSessions.set(sessionToken, stored);

      res.json(serializeUserSession(stored));
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Complete Pronote 2FA / Security challenge if requested by establishment
  app.post('/api/pronote/complete-security', async (req: Request, res: Response) => {
    try {
      const { challengeId, pin, deviceName, password } = req.body ?? {};
      if (typeof challengeId !== 'string' || !pendingChallenges.has(challengeId)) {
        res.status(400).json({ error: 'Session de sécurité expirée. Reconnectez-vous.' });
        return;
      }
      const challenge = pendingChallenges.get(challengeId)!;
      const { session, security, deviceUUID } = challenge;

      if (typeof pin === 'string' && pin.trim()) {
        const pinOk = await securityCheckPIN(session, pin.trim());
        if (!pinOk) {
          res.status(401).json({ error: 'Code PIN incorrect.' });
          return;
        }
      }

      await securitySave(session, security.handle, {
        pin: typeof pin === 'string' && pin.trim() ? pin.trim() : undefined,
        deviceName:
          typeof deviceName === 'string' && deviceName.trim()
            ? deviceName.trim().slice(0, 30)
            : 'PronotePlus Mobile',
        password: typeof password === 'string' && password ? password : undefined,
        mode: security.handle.shouldCustomDoubleAuth
          ? DoubleAuthMode.MGDA_NotificationSeulement
          : security.handle.defaultSecurityMode,
      });

      const refreshInfo = await finishLoginManually(
        session,
        security.handle.context.authentication,
        security.handle.context.identity,
        security.handle.context.initialUsername
      );
      pendingChallenges.delete(challengeId);

      startPresenceInterval(session);
      const sessionToken = crypto.randomBytes(32).toString('hex');
      const stored: StoredSession = {
        id: sessionToken,
        session,
        refreshInfo,
        deviceUUID,
        lastActivity: Date.now(),
        cachedDiscussions: [],
        cachedNews: [],
      };
      activeSessions.set(sessionToken, stored);

      res.json(serializeUserSession(stored));
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/pronote/logout', requirePronoteSession, (req: AuthenticatedRequest, res: Response) => {
    const stored = req.pronoteSession!;
    try {
      clearPresenceInterval(stored.session);
    } catch {
      // ignore
    }
    activeSessions.delete(stored.id);
    res.json({ ok: true });
  });

  app.post('/api/pronote/switch-child', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stored = req.pronoteSession!;
      const idx = Number(req.body?.index);
      if (!Number.isInteger(idx) || idx < 0 || idx >= stored.session.user.resources.length) {
        res.status(400).json({ error: 'Élève invalide.' });
        return;
      }
      use(stored.session, idx);
      res.json(serializeUserSession(stored));
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Dashboard summary
  app.get('/api/pronote/dashboard', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const currentWeek = getValidatedWeekNumber(req.query.week, session);
      const gradesPeriod = getPeriodForTab(session, TabLocation.Grades);
      const notebookPeriod = getPeriodForTab(session, TabLocation.Notebook);

      const safe = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
        try {
          return await fn();
        } catch {
          return fallback;
        }
      };

      const [timetable, nextTimetable, assignments, grades, notebookData, newsData, menusData] = await Promise.all([
        safe(() => fetchTimetableBundle(session, currentWeek), null),
        safe(() => fetchTimetableBundle(session, Math.min(60, currentWeek + 1)), null),
        safe(() => assignmentsFromWeek(session, currentWeek, currentWeek + 1), []),
        gradesPeriod ? safe(() => gradesOverview(session, gradesPeriod), null) : Promise.resolve(null),
        notebookPeriod ? safe(() => notebook(session, notebookPeriod), null) : Promise.resolve(null),
        safe(() => news(session), null),
        safe(() => menus(session, new Date()), null),
      ]);

      if (newsData) {
        req.pronoteSession!.cachedNews = newsData.items;
      }

      res.json({
        currentWeek,
        timetable,
        nextTimetable,
        assignments: Array.isArray(assignments) ? assignments : [],
        grades,
        notebook: notebookData,
        news: newsData
          ? {
              categories: Array.isArray(newsData.categories) ? newsData.categories : [],
              items: (Array.isArray(newsData.items) ? newsData.items : []).map((item) => ({
                id: item.id,
                is: item.is,
                title: item.title,
                category: item.category || { id: '', name: 'Information' },
                creationDate: item.creationDate,
                startDate: item.startDate,
                endDate: item.endDate,
                author: item.author || '',
                read: Boolean(item.read),
                content: item.is === 'information' ? item.content : undefined,
                needToAcknowledge: item.is === 'information' ? Boolean(item.needToAcknowledge) : false,
                acknowledged: item.is === 'information' ? Boolean(item.acknowledged) : false,
              })),
            }
          : null,
        menus: menusData,
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Timetable by week
  app.get('/api/pronote/timetable', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const weekNumber = getValidatedWeekNumber(req.query.week, session);
      const bundle = await fetchTimetableBundle(session, weekNumber);
      res.json(bundle);
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Lesson resource details
  app.get('/api/pronote/resource/:id', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const resourceId = String(req.params.id || '').trim();
      if (!resourceId) {
        res.status(400).json({ error: 'Identifiant de ressource manquant.' });
        return;
      }
      const data = await fetchResource(session, resourceId);
      res.json(data);
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Assignments (homework)
  app.get('/api/pronote/assignments', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const weekNumber = getValidatedWeekNumber(req.query.week, session);
      const extendsTo = req.query.extend ? getValidatedWeekNumber(req.query.extend, session) : weekNumber + 1;
      const items = await assignmentsFromWeek(session, weekNumber, extendsTo);
      res.json({ weekNumber, items });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Toggle homework done
  app.post('/api/pronote/assignments/:id/toggle', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const id = String(req.params.id || '');
      const done = Boolean(req.body?.done);
      await assignmentStatus(session, id, done);
      res.json({ ok: true, id, done });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Lesson contents (Cahier de textes -> Contenus)
  app.get('/api/pronote/resources', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const weekNumber = getValidatedWeekNumber(req.query.week, session);
      const items = await resourcesFromWeek(session, weekNumber);
      res.json({ weekNumber, items });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Grades
  app.get('/api/pronote/grades', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : undefined;
      const period = getPeriodForTab(session, TabLocation.Grades, periodId);
      if (!period) {
        res.status(404).json({ error: 'Aucune période de notation disponible.' });
        return;
      }
      const overview = await gradesOverview(session, period);
      const tab = session.userResource.tabs.get(TabLocation.Grades);
      res.json({
        period,
        periods: tab?.periods || session.instance.periods,
        overview,
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Gradebook (Bulletins)
  app.get('/api/pronote/gradebook', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : undefined;
      const period = getPeriodForTab(session, TabLocation.Gradebook, periodId);
      if (!period) {
        res.status(404).json({ error: 'Aucun bulletin disponible.' });
        return;
      }
      const data = await gradebook(session, period);
      res.json({ period, gradebook: data });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Evaluations (Competences)
  app.get('/api/pronote/evaluations', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : undefined;
      const period = getPeriodForTab(session, TabLocation.Evaluations, periodId);
      if (!period) {
        res.status(404).json({ error: 'Aucune période de compétences disponible.' });
        return;
      }
      const items = await evaluations(session, period);
      const tab = session.userResource.tabs.get(TabLocation.Evaluations);
      res.json({
        period,
        periods: tab?.periods || session.instance.periods,
        items,
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Vie scolaire (Notebook)
  app.get('/api/pronote/notebook', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : undefined;
      const period = getPeriodForTab(session, TabLocation.Notebook, periodId);
      if (!period) {
        res.status(404).json({ error: 'Aucune période de vie scolaire disponible.' });
        return;
      }
      const data = await notebook(session, period);
      const tab = session.userResource.tabs.get(TabLocation.Notebook);
      res.json({
        period,
        periods: tab?.periods || session.instance.periods,
        notebook: data,
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Discussions list
  app.get('/api/pronote/discussions', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stored = req.pronoteSession!;
      const data = await discussions(stored.session);
      stored.cachedDiscussions = data.items;
      res.json({
        folders: data.folders,
        items: data.items.map((d, index) => ({
          index,
          creator: d.creator,
          recipientName: d.recipientName,
          date: d.date,
          subject: d.subject,
          numberOfMessages: d.numberOfMessages,
          numberOfMessagesUnread: d.numberOfMessagesUnread,
          closed: d.closed,
          folders: d.folders,
        })),
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Discussion messages
  app.get('/api/pronote/discussions/:index/messages', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stored = req.pronoteSession!;
      const index = Number.parseInt(String(req.params.index), 10);
      if (!Number.isInteger(index) || index < 0 || index >= stored.cachedDiscussions.length) {
        res.status(404).json({ error: 'Discussion introuvable.' });
        return;
      }
      const disc = stored.cachedDiscussions[index];
      const msgs = await discussionMessages(stored.session, disc, true);
      await discussionRead(stored.session, disc).catch(() => undefined);
      res.json(msgs);
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Reply in discussion
  app.post('/api/pronote/discussions/:index/reply', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stored = req.pronoteSession!;
      const index = Number.parseInt(String(req.params.index), 10);
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
      if (!Number.isInteger(index) || index < 0 || index >= stored.cachedDiscussions.length) {
        res.status(404).json({ error: 'Discussion introuvable.' });
        return;
      }
      if (!content) {
        res.status(400).json({ error: 'Le message ne peut pas être vide.' });
        return;
      }
      const disc = stored.cachedDiscussions[index];
      await discussionSendMessage(stored.session, disc, content);
      const msgs = await discussionMessages(stored.session, disc, false);
      res.json(msgs);
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // School News
  app.get('/api/pronote/news', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stored = req.pronoteSession!;
      const data = await news(stored.session);
      stored.cachedNews = data.items;
      res.json({
        categories: Array.isArray(data.categories) ? data.categories : [],
        items: (Array.isArray(data.items) ? data.items : []).map((item) => ({
          id: item.id,
          is: item.is,
          title: item.title,
          category: item.category || { id: '', name: 'Information' },
          creationDate: item.creationDate,
          startDate: item.startDate,
          endDate: item.endDate,
          author: item.author || '',
          read: Boolean(item.read),
          content: item.is === 'information' ? item.content : undefined,
          attachments: item.is === 'information' ? item.attachments || [] : [],
          needToAcknowledge: item.is === 'information' ? Boolean(item.needToAcknowledge) : false,
          acknowledged: item.is === 'information' ? Boolean(item.acknowledged) : false,
          questions: item.is === 'survey' ? item.questions || [] : [],
        })),
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Acknowledge / mark news read
  app.post('/api/pronote/news/:id/acknowledge', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stored = req.pronoteSession!;
      const id = String(req.params.id || '');
      const item = stored.cachedNews.find((n) => n.id === id);
      if (!item) {
        res.status(404).json({ error: 'Information introuvable.' });
        return;
      }
      if (item.is === 'information' && item.needToAcknowledge && !item.acknowledged) {
        await newsInformationAcknowledge(stored.session, item, true);
      } else {
        await newsRead(stored.session, item, true);
      }
      res.json({ ok: true });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Canteen menus
  app.get('/api/pronote/menus', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
      const targetDate = dateStr ? new Date(dateStr) : new Date();
      const data = await menus(session, Number.isNaN(targetDate.getTime()) ? new Date() : targetDate);
      res.json(data);
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Student account details
  app.get('/api/pronote/account', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { session } = req.pronoteSession!;
      const data = await account(session);
      res.json(data);
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Full offline sync bundle
  app.get('/api/pronote/sync-all', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stored = req.pronoteSession!;
      const { session } = stored;
      const currentWeek = Math.max(1, translateToWeekNumber(new Date(), session.instance.firstMonday));
      const tabs = session.userResource.tabs;

      const safe = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
        try {
          return await fn();
        } catch {
          return fallback;
        }
      };

      const gradesPeriod = getPeriodForTab(session, TabLocation.Grades);
      const evalPeriod = getPeriodForTab(session, TabLocation.Evaluations);
      const notebookPeriod = getPeriodForTab(session, TabLocation.Notebook);

      const [ttCurrent, ttNext, assignments, resources, grades, evals, nb, newsData, discData, menusData, accountData] =
        await Promise.all([
          safe(() => fetchTimetableBundle(session, currentWeek), null),
          safe(() => fetchTimetableBundle(session, currentWeek + 1), null),
          safe(() => assignmentsFromWeek(session, currentWeek, currentWeek + 2), []),
          safe(() => resourcesFromWeek(session, currentWeek, currentWeek + 1), []),
          gradesPeriod ? safe(() => gradesOverview(session, gradesPeriod), null) : null,
          evalPeriod ? safe(() => evaluations(session, evalPeriod), []) : [],
          notebookPeriod ? safe(() => notebook(session, notebookPeriod), null) : null,
          safe(() => news(session), null),
          safe(() => discussions(session), null),
          safe(() => menus(session, new Date()), null),
          safe(() => account(session), null),
        ]);

      if (discData) {
        stored.cachedDiscussions = discData.items;
      }
      if (newsData) {
        stored.cachedNews = newsData.items;
      }

      res.json({
        syncedAt: new Date().toISOString(),
        currentWeek,
        timetables: {
          ...(ttCurrent ? { [currentWeek]: ttCurrent } : {}),
          ...(ttNext ? { [currentWeek + 1]: ttNext } : {}),
        },
        assignments,
        resources,
        grades: grades
          ? {
              period: gradesPeriod,
              periods: tabs.get(TabLocation.Grades)?.periods || session.instance.periods,
              overview: grades,
            }
          : null,
        evaluations: evals,
        notebook: nb
          ? {
              period: notebookPeriod,
              periods: tabs.get(TabLocation.Notebook)?.periods || session.instance.periods,
              notebook: nb,
            }
          : null,
        news: newsData
          ? {
              categories: Array.isArray(newsData.categories) ? newsData.categories : [],
              items: (Array.isArray(newsData.items) ? newsData.items : []).map((item) => ({
                id: item.id,
                is: item.is,
                title: item.title,
                category: item.category || { id: '', name: 'Information' },
                creationDate: item.creationDate,
                startDate: item.startDate,
                endDate: item.endDate,
                author: item.author || '',
                read: Boolean(item.read),
                content: item.is === 'information' ? item.content : undefined,
                attachments: item.is === 'information' ? item.attachments || [] : [],
                needToAcknowledge: item.is === 'information' ? Boolean(item.needToAcknowledge) : false,
                acknowledged: item.is === 'information' ? Boolean(item.acknowledged) : false,
              })),
            }
          : null,
        discussions: discData
          ? {
              folders: discData.folders,
              items: discData.items.map((d, index) => ({
                index,
                creator: d.creator,
                recipientName: d.recipientName,
                date: d.date,
                subject: d.subject,
                numberOfMessages: d.numberOfMessages,
                numberOfMessagesUnread: d.numberOfMessagesUnread,
                closed: d.closed,
                folders: d.folders,
              })),
            }
          : null,
        menus: menusData,
        account: accountData,
      });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });


  // ─── Assistant IA (Groq) ──────────────────────────────────────────────
  // Les modèles Groq changent souvent : on interroge la liste active et on choisit automatiquement.
  const TEXT_PREFS = [
    'openai/gpt-oss-120b',
    'llama-3.3-70b-versatile',
    'openai/gpt-oss-20b',
    'qwen/qwen3-32b',
    'llama-3.1-8b-instant',
  ];
  const VISION_PREFS = [
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'meta-llama/llama-4-maverick-17b-128e-instruct',
    'qwen/qwen3.6-27b',
  ];
  let modelCache: { ids: string[]; at: number } | null = null;

  async function listGroqModels(apiKey: string, force = false): Promise<string[]> {
    if (!force && modelCache && Date.now() - modelCache.at < 10 * 60 * 1000) return modelCache.ids;
    const r = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error?.message || `Erreur IA (${r.status})`);
    const ids = (j?.data || []).filter((m: any) => m?.active !== false).map((m: any) => String(m.id));
    modelCache = { ids, at: Date.now() };
    return ids;
  }

  async function pickModel(apiKey: string, vision: boolean, force = false): Promise<string> {
    const override = vision ? process.env.GROQ_VISION_MODEL : process.env.GROQ_TEXT_MODEL;
    if (override) return override;
    const ids = await listGroqModels(apiKey, force);
    const prefs = vision ? VISION_PREFS : TEXT_PREFS;
    const found = prefs.find((p) => ids.includes(p));
    if (found) return found;
    const bad = /whisper|tts|guard|safeguard|embed|orpheus|compound|prompt-guard/i;
    const fallback = vision
      ? ids.find((i) => /vision|scout|maverick|qwen.*(vl|\d)/i.test(i) && !bad.test(i))
      : ids.find((i) => !bad.test(i) && /llama|gpt-oss|qwen|kimi|deepseek|gemma/i.test(i));
    if (!fallback) throw new Error('Aucun modèle Groq compatible trouvé pour cette clé.');
    return fallback;
  }

  const fmtDay = (d: Date) =>
    d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
  const fmtHour = (d: Date) =>
    d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

  async function buildAiContext(session: SessionHandle): Promise<string> {
    const now = new Date();
    const currentWeek = Math.max(1, translateToWeekNumber(now, session.instance.firstMonday));
    const [tt1, tt2, assignments] = await Promise.all([
      fetchTimetableBundle(session, currentWeek).catch(() => null),
      fetchTimetableBundle(session, Math.min(60, currentWeek + 1)).catch(() => null),
      assignmentsFromWeek(session, currentWeek, Math.min(60, currentWeek + 2)).catch(() => []),
    ]);

    const classList = (bundle: any): any[] =>
      bundle && Array.isArray(bundle.classes)
        ? [...bundle.classes].sort(
            (a: any, b: any) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
          )
        : [];
    const week1 = classList(tt1);
    const week2 = classList(tt2);

    const isProblem = (c: any) => c.canceled || /absent|annul|modifi|chang|dispens/i.test(String(c.status || ''));
    const describe = (c: any) => {
      const start = new Date(c.startDate);
      const end = new Date(c.endDate);
      const name = c.subject?.name || c.title || (c.is === 'detention' ? 'Retenue' : 'Activité');
      const flags: string[] = [];
      if (c.canceled) flags.push('COURS ANNULÉ');
      if (c.status) flags.push(`statut: ${c.status}`);
      if (c.exempted) flags.push('dispensé');
      if (c.test) flags.push('DEVOIR SURVEILLÉ / évaluation');
      const teachers = c.teacherNames?.length ? ` | prof: ${c.teacherNames.join(', ')}` : '';
      const rooms = c.classrooms?.length ? ` | salle: ${c.classrooms.join(', ')}` : '';
      const notes = c.notes ? ` | note: ${String(c.notes).slice(0, 160)}` : '';
      return `${fmtDay(start)} ${fmtHour(start)}-${fmtHour(end)} ${name}${teachers}${rooms}${
        flags.length ? ` [${flags.join(' ; ')}]` : ''
      }${notes}`;
    };

    const isUpcoming = (c: any) => new Date(c.endDate).getTime() > now.getTime();
    const lines: string[] = [];

    // 1) Ce qui pose problème et reste À VENIR (réponse directe à « y a des profs absents ? »)
    const upcomingProblems = [...week1, ...week2].filter((c) => isProblem(c) && isUpcoming(c));
    lines.push('\n## COURS ANNULÉS / PROFS ABSENTS / CHANGEMENTS — SEULEMENT CE QUI EST À VENIR');
    if (!upcomingProblems.length) lines.push('(aucun à venir)');
    upcomingProblems.forEach((c) => lines.push(`- ${describe(c)}`));

    const pastProblems = week1.filter((c) => isProblem(c) && !isUpcoming(c));
    lines.push('\n## COURS ANNULÉS / ABSENCES DÉJÀ PASSÉS CETTE SEMAINE (à ne citer que si on te le demande)');
    if (!pastProblems.length) lines.push('(aucun)');
    pastProblems.forEach((c) => lines.push(`- ${describe(c)}`));

    // 2) Emploi du temps complet : à venir puis déjà passé
    const renderBlock = (title: string, list: any[]) => {
      lines.push(`\n## ${title}`);
      if (!list.length) {
        lines.push('(rien)');
        return;
      }
      let lastDay = '';
      for (const c of list) {
        const day = fmtDay(new Date(c.startDate));
        if (day !== lastDay) {
          lines.push(`\n### ${day}`);
          lastDay = day;
        }
        const d = describe(c);
        lines.push(`- ${d.slice(d.indexOf(' ', day.length) + 1)}`);
      }
    };
    renderBlock(`EMPLOI DU TEMPS À VENIR — semaine actuelle (n°${currentWeek})`, week1.filter(isUpcoming));
    renderBlock(`EMPLOI DU TEMPS À VENIR — semaine suivante (n°${currentWeek + 1})`, week2.filter(isUpcoming));
    renderBlock('COURS DÉJÀ PASSÉS CETTE SEMAINE (ne pas les présenter comme à venir)', week1.filter((c) => !isUpcoming(c)));

    // 3) Devoirs : à faire (échéance à venir) / en retard / le reste ignoré
    // Comparaison par jour calendaire à Paris (le serveur tourne en UTC)
    const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
    const todayKey = dayKey(now);
    const items = (Array.isArray(assignments) ? assignments : []) as any[];
    const fmtAssignment = (a: any) => {
      const desc = stripHtml(a.description).slice(0, 500);
      const files = a.attachments?.length ? ` (pièces jointes: ${a.attachments.map((x: any) => x.name).join(', ')})` : '';
      return `- Pour le ${fmtDay(new Date(a.deadline))} — ${a.subject?.name || 'Matière'} : ${desc}${files}`;
    };
    const byDeadline = (x: any, y: any) => new Date(x.deadline).getTime() - new Date(y.deadline).getTime();
    const todo = items.filter((a) => !a.done && dayKey(new Date(a.deadline)) >= todayKey).sort(byDeadline);
    const late = items.filter((a) => !a.done && dayKey(new Date(a.deadline)) < todayKey).sort(byDeadline);
    const doneSoon = items.filter((a) => a.done && dayKey(new Date(a.deadline)) >= todayKey).sort(byDeadline);

    lines.push('\n## DEVOIRS À FAIRE (échéance aujourd’hui ou plus tard)');
    if (!todo.length) lines.push('(aucun)');
    todo.forEach((a) => lines.push(fmtAssignment(a)));
    lines.push('\n## DEVOIRS EN RETARD (non faits, échéance dépassée)');
    if (!late.length) lines.push('(aucun)');
    late.forEach((a) => lines.push(fmtAssignment(a)));
    if (doneSoon.length) {
      lines.push('\n## DEVOIRS DÉJÀ FAITS (échéance à venir)');
      doneSoon.forEach((a) => lines.push(fmtAssignment(a)));
    }
    return lines.join('\n');
  }

  app.post('/api/ai/chat', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const apiKey = process.env.GROQ_API_KEY;
      if (!apiKey) {
        res.status(500).json({ error: 'Clé API Groq absente sur le serveur (GROQ_API_KEY).' });
        return;
      }
      const { session } = req.pronoteSession!;
      const incoming = Array.isArray(req.body?.messages) ? req.body.messages.slice(-20) : [];
      if (!incoming.length) {
        res.status(400).json({ error: 'Aucun message.' });
        return;
      }

      const messages: any[] = incoming.map((m: any) => {
        const role = m.role === 'assistant' ? 'assistant' : 'user';
        const images: string[] = role === 'user' && Array.isArray(m.images) ? m.images.slice(0, 4) : [];
        if (images.length) {
          return {
            role,
            content: [
              { type: 'text', text: String(m.content || '').slice(0, 6000) || 'Regarde cette image.' },
              ...images
                .filter((u) => typeof u === 'string' && u.startsWith('data:image/'))
                .map((u) => ({ type: 'image_url', image_url: { url: u } })),
            ],
          };
        }
        return { role, content: String(m.content || '').slice(0, 6000) };
      });

      const hasImage = messages.some((m) => Array.isArray(m.content));
      // Le modèle vision ne gère que les images sur le dernier tour : on aplatit l'historique plus ancien
      const lastImgIdx = messages.map((m) => Array.isArray(m.content)).lastIndexOf(true);
      const finalMessages = messages.map((m, i) =>
        Array.isArray(m.content) && i !== lastImgIdx
          ? { role: m.role, content: `${m.content[0]?.text || ''} [image envoyée plus tôt]` }
          : m
      );

      let context = '';
      try {
        context = await buildAiContext(session);
      } catch {
        context = '(Impossible de récupérer l’emploi du temps et les devoirs pour le moment.)';
      }

      const userName = (req.body?.userName as string) || 'l’élève';
      const now = new Date();
      const system = [
        `Tu es HMD, l’assistant IA intégré à l’application Pronote+ de ${userName}. Tu parles en français, de façon naturelle, claire et décontractée (tutoiement), sans longs pavés.`,
        `Nous sommes le ${fmtDay(now)}, il est ${fmtHour(now)} (heure de Paris).`,
        `Tu connais l’emploi du temps et les devoirs de l’élève (ci-dessous, données réelles issues de Pronote). Utilise-les pour répondre précisément, par exemple : profs absents (cours marqués ANNULÉ ou avec un statut comme « Prof. absent »), changements de salle, prochains devoirs, ce qu’il y a demain, organiser le travail.`,
        `Règle de temps IMPORTANTE : « maintenant » = la date et l’heure ci-dessus. Quand on te parle de « cette semaine », « demain », « bientôt » ou de ce qu’il y a à faire, ne parle QUE de ce qui est à venir (sections « À VENIR » et « DEVOIRS À FAIRE »). Ne cite jamais comme si c’était à venir un cours, une absence ou un devoir dont la date est passée ; s’il y a des absences passées cette semaine, tu peux juste le mentionner à la fin en précisant clairement « déjà passé ». Les devoirs en retard se signalent comme « en retard », pas comme « à faire ». Dis le jour ET la date (ex : « jeudi 10 décembre ») pour éviter toute confusion. Règles : ne jamais inventer un cours, un prof ou un devoir absent des données. Si une info n’y est pas, dis-le. Pour aider sur un devoir, explique et guide l’élève pour qu’il comprenne, sans juste donner la réponse brute quand c’est un exercice noté. Si une image est fournie, analyse-la (énoncé, exercice, photo de cahier…).`,
        context,
      ].join('\n');

      const callGroq = async (model: string) => {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            messages: [{ role: 'system', content: system }, ...finalMessages],
            temperature: 0.5,
            max_tokens: 1500,
          }),
        });
        const raw = await r.text();
        let d: any = {};
        try {
          d = JSON.parse(raw);
        } catch {
          /* ignore */
        }
        return { r, d };
      };

      let model = await pickModel(apiKey, hasImage);
      let { r: groqRes, d: data } = await callGroq(model);
      if (!groqRes.ok && /does not exist|decommission|not found|no access/i.test(data?.error?.message || '')) {
        modelCache = null;
        model = await pickModel(apiKey, hasImage, true);
        ({ r: groqRes, d: data } = await callGroq(model));
      }
      if (!groqRes.ok) {
        const msg = data?.error?.message || `Erreur IA (${groqRes.status})`;
        res.status(groqRes.status === 429 ? 429 : 502).json({ error: msg });
        return;
      }
      res.json({ reply: String(data?.choices?.[0]?.message?.content || '…').replace(/<think>[\s\S]*?<\/think>/g, '').trim() });
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });


  const stripHtml = (html: unknown) =>
    String(html ?? '')
      .replace(/<\s*br\s*\/?>/gi, ' ')
      .replace(/<\/(div|p|li|tr|h\d)>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim();

  // ─── Alertes à l'ouverture : cours annulés + évaluations à venir ──────────
  const alertsCache = new Map<string, { at: number; data: any }>();
  const parisKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  const dayDiff = (target: Date, from: Date) => {
    const [ty, tm, td] = parisKey(target).split('-').map(Number);
    const [fy, fm, fd] = parisKey(from).split('-').map(Number);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
  };
  const EVAL_REGEX =
    /(éval|eval|contr[ôo]le|\bD\.?S\.?\b|interro|\btest\b|examen|dict[ée]e? not|bac blanc|devoir surveill|\bCC\b|\bTP not)/i;

  const normText = (t: string) =>
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  /** Renvoie id → phrase du devoir qui annonce l'évaluation (vérifiée mot pour mot dans le texte). */
  async function detectEvaluationsWithAI(
    items: { id: string; subject: string; date: string; text: string }[]
  ): Promise<Map<string, string>> {
    const apiKey = process.env.GROQ_API_KEY;
    const fallback = () => {
      const out = new Map<string, string>();
      for (const i of items) {
        const m = i.text.match(EVAL_REGEX);
        if (m && m.index !== undefined) {
          out.set(i.id, i.text.slice(Math.max(0, m.index - 30), m.index + 60).trim());
        }
      }
      return out;
    };
    if (!apiKey || !items.length) return fallback();
    try {
      const model = await pickModel(apiKey, false);
      const listing = items.map((i) => `${i.id} | ${i.subject} | pour le ${i.date} | ${i.text}`).join('\n');
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 700,
          messages: [
            {
              role: 'system',
              content:
                'Tu analyses des devoirs de collège/lycée. Pour chaque ligne (id | matière | date | texte), repère UNIQUEMENT ceux dont le texte ANNONCE EXPLICITEMENT une évaluation : contrôle, DS, interrogation/interro, évaluation, test noté, dictée notée, examen, bac blanc, oral noté, blind test annoncé en éducation musicale. ' +
                'Un devoir à faire, une leçon à apprendre, des exercices, un texte à relire ou "bien apprendre" quelque chose NE sont PAS des évaluations, sauf si le texte écrit lui-même qu’il y aura un contrôle/une évaluation/une interro. Dans le doute, ne retiens pas. ' +
                'Pour chaque devoir retenu, recopie MOT POUR MOT, dans "quote", la phrase ou le morceau de phrase du texte qui annonce l’évaluation (10 à 120 caractères, sans rien changer). ' +
                'Réponds UNIQUEMENT par un JSON de la forme {"items":[{"id":"...","quote":"..."}]}, ou {"items":[]} s’il n’y en a aucun. Aucun autre texte.',
            },
            { role: 'user', content: listing },
          ],
        }),
      });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return fallback();
      const content = String(j?.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '');
      const m = content.match(/\{[\s\S]*\}/);
      const parsed = m ? JSON.parse(m[0]) : null;
      if (!parsed || !Array.isArray(parsed.items)) return fallback();
      const byId = new Map(items.map((i) => [i.id, i]));
      const out = new Map<string, string>();
      for (const it of parsed.items) {
        const src = byId.get(String(it?.id));
        const quote = String(it?.quote || '').trim();
        // Garde-fou anti-hallucination : la citation doit réellement figurer dans le devoir
        if (src && quote.length >= 4 && normText(src.text).includes(normText(quote))) {
          out.set(src.id, quote);
        }
      }
      return out;
    } catch {
      return fallback();
    }
  }

  app.get('/api/alerts', requirePronoteSession, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const cacheKey = String(req.headers.authorization || '');
      const cached = alertsCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
        res.json(cached.data);
        return;
      }
      const { session } = req.pronoteSession!;
      const now = new Date();
      const currentWeek = Math.max(1, translateToWeekNumber(now, session.instance.firstMonday));
      const [tt1, tt2, assignments] = await Promise.all([
        fetchTimetableBundle(session, currentWeek).catch(() => null),
        fetchTimetableBundle(session, Math.min(60, currentWeek + 1)).catch(() => null),
        assignmentsFromWeek(session, currentWeek, Math.min(60, currentWeek + 2)).catch(() => []),
      ]);
      const classes: any[] = [...((tt1 as any)?.classes || []), ...((tt2 as any)?.classes || [])].sort(
        (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
      );

      // Cours annulés / profs absents dans les 7 prochains jours (couvre lundi→vendredi si on est le week-end)
      const cancellations = classes
        .filter((c) => {
          const upcoming = new Date(c.endDate).getTime() > now.getTime();
          const d = dayDiff(new Date(c.startDate), now);
          const bad = c.canceled || /annul|absent/i.test(String(c.status || ''));
          return upcoming && bad && d >= 0 && d <= 7;
        })
        .map((c) => ({
          id: String(c.id || `${c.startDate}-${c.subject?.name}`),
          subject: c.subject?.name || c.title || 'Cours',
          teachers: c.teacherNames || [],
          start: new Date(c.startDate).toISOString(),
          end: new Date(c.endDate).toISOString(),
          room: c.classrooms?.[0] || null,
          kind: c.canceled ? 'annulé' : String(c.status || 'modifié'),
          daysUntil: dayDiff(new Date(c.startDate), now),
        }));

      // Évaluations à moins de 5 jours : devoirs analysés par l'IA + cours marqués « évaluation » par Pronote
      const hw = ((Array.isArray(assignments) ? assignments : []) as any[])
        .map((a) => ({
          id: String(a.id),
          subject: a.subject?.name || 'Matière',
          dateObj: new Date(a.deadline),
          text: stripHtml(a.description).slice(0, 600),
        }))
        .filter((a) => a.text && dayDiff(a.dateObj, now) >= 0 && dayDiff(a.dateObj, now) <= 5)
        .slice(0, 25);
      const evalQuotes = await detectEvaluationsWithAI(
        hw.map((a) => ({ id: a.id, subject: a.subject, date: fmtDay(a.dateObj), text: a.text }))
      );
      const evaluations: any[] = hw
        .filter((a) => evalQuotes.has(a.id))
        .map((a) => ({
          id: `hw-${a.id}`,
          subject: a.subject,
          date: a.dateObj.toISOString(),
          daysUntil: dayDiff(a.dateObj, now),
          source: 'devoirs',
          text: evalQuotes.get(a.id) || '',
        }));
      for (const c of classes) {
        if (!c.test || c.canceled) continue;
        const d = dayDiff(new Date(c.startDate), now);
        if (d < 0 || d > 5 || new Date(c.endDate).getTime() <= now.getTime()) continue;
        const subject = c.subject?.name || c.title || 'Cours';
        if (evaluations.some((e) => e.subject === subject && e.daysUntil === d)) continue;
        evaluations.push({
          id: `tt-${c.id || c.startDate}`,
          subject,
          date: new Date(c.startDate).toISOString(),
          daysUntil: d,
          source: 'emploi du temps',
          text: '',
        });
      }
      evaluations.sort((a, b) => a.daysUntil - b.daysUntil);

      const data = { cancellations, evaluations, generatedAt: now.toISOString() };
      if (alertsCache.size > 200) alertsCache.clear();
      alertsCache.set(cacheKey, { at: Date.now(), data });
      res.json(data);
    } catch (err) {
      const mapped = mapPronoteError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });


  // ─── Outils de diagnostic / mise à jour ──────────────────────────────────
  const serverStartedAt = new Date().toISOString();
  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      startedAt: serverStartedAt,
      commit: process.env.RENDER_GIT_COMMIT || null,
      node: process.version,
      production: process.env.NODE_ENV === 'production',
    });
  });

  // Ouvre /api/reset : supprime l'ancienne copie de l'app (service worker + caches), sans te déconnecter
  app.get('/api/reset', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mise à jour</title>
<style>body{font-family:system-ui,sans-serif;background:#0b0f19;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;padding:24px}p{max-width:320px;line-height:1.5}</style></head>
<body><p id="m">Mise à jour de l’application…</p>
<script>
(async () => {
  const m = document.getElementById('m');
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    m.textContent = 'Ancienne version supprimée ✓ Redirection vers la nouvelle…';
  } catch (e) {
    m.textContent = 'Nettoyage partiel, redirection…';
  }
  setTimeout(() => { location.replace('/?maj=' + Date.now()); }, 1200);
})();
</script></body></html>`);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Route API introuvable.', code: 'API_NOT_FOUND' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api')) {
      next(err);
      return;
    }
    const mapped = mapPronoteError(err);
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    // Le HTML et le service worker ne doivent jamais rester en cache : sinon l'ancienne version persiste
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (/(index\.html|sw\.js|registerSW\.js|manifest\.webmanifest)$/.test(filePath)) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.use((_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pronote+ server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
