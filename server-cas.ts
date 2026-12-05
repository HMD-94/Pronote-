import net from 'node:net';

export interface EntProviderInfo {
  id: string;
  label: string;
  region: string;
}

export const ENT_PROVIDERS: EntProviderInfo[] = [
  { id: 'auto', label: 'Détection automatique (ENT ou Pronote direct)', region: 'Automatique' },
  { id: 'direct', label: 'Identifiants Pronote directs (sans ENT)', region: 'Automatique' },
  { id: 'monlycee_idf', label: 'MonLycée.net (Île-de-France)', region: 'Île-de-France' },
  { id: 'paris_classe_numerique', label: 'Paris Classe Numérique (75)', region: 'Île-de-France' },
  { id: 'ent77', label: 'ENT77 — Seine-et-Marne', region: 'Île-de-France' },
  { id: 'ent_ecollege78', label: 'eCollège78 — Yvelines', region: 'Île-de-France' },
  { id: 'ent_essonne', label: 'MonCollège — Essonne (91)', region: 'Île-de-France' },
  { id: 'cas_seinesaintdenis_edu', label: 'WebCollège — Seine-Saint-Denis (93)', region: 'Île-de-France' },
  { id: 'ent_94', label: 'ENT94 — Val-de-Marne (OpenENT)', region: 'Île-de-France' },
  { id: 'val_de_marne', label: 'MonCollège 94 — Val-de-Marne (CAS)', region: 'Île-de-France' },
  { id: 'val_doise', label: "MonCollège 95 — Val-d'Oise", region: 'Île-de-France' },
  { id: 'ent_hdf', label: 'ENT Hauts-de-France / Somme', region: 'Hauts-de-France' },
  { id: 'l_normandie', label: "L'Éduc de Normandie", region: 'Normandie' },
  { id: 'cas_arsene76', label: 'Arsène76 (Seine-Maritime — direct)', region: 'Normandie' },
  { id: 'cas_arsene76_edu', label: 'Arsène76 (Seine-Maritime — ÉduConnect)', region: 'Normandie' },
  { id: 'cas_ent27', label: 'ENT27 (Eure)', region: 'Normandie' },
  { id: 'ent_auvergnerhonealpe', label: 'ENT Auvergne-Rhône-Alpes', region: 'Auvergne-Rhône-Alpes' },
  { id: 'laclasse_lyon', label: 'LaClasse.com (Métropole de Lyon — direct)', region: 'Auvergne-Rhône-Alpes' },
  { id: 'laclasse_educonnect', label: 'LaClasse.com (Métropole de Lyon — ÉduConnect)', region: 'Auvergne-Rhône-Alpes' },
  { id: 'cas_cybercolleges42_edu', label: 'CyberCollèges 42 (Loire)', region: 'Auvergne-Rhône-Alpes' },
  { id: 'monbureaunumerique', label: 'Mon Bureau Numérique (Grand Est / Reims)', region: 'Grand Est' },
  { id: 'occitanie_montpellier', label: 'Mon ENT Occitanie (Montpellier direct)', region: 'Occitanie' },
  { id: 'occitanie_montpellier_educonnect', label: 'Mon ENT Occitanie (Montpellier ÉduConnect)', region: 'Occitanie' },
  { id: 'occitanie_toulouse_edu', label: 'Mon ENT Occitanie (Toulouse ÉduConnect)', region: 'Occitanie' },
  { id: 'ecollege_haute_garonne_edu', label: 'eCollège Haute-Garonne (31)', region: 'Occitanie' },
  { id: 'lyceeconnecte_aquitaine', label: 'Lycée Connecté (Nouvelle-Aquitaine direct)', region: 'Nouvelle-Aquitaine' },
  { id: 'lyceeconnecte_edu', label: 'Lycée Connecté (ÉduConnect)', region: 'Nouvelle-Aquitaine' },
  { id: 'ac_poitiers', label: 'Académie de Poitiers', region: 'Nouvelle-Aquitaine' },
  { id: 'ent_creuse', label: 'ENT Creuse (23 — direct)', region: 'Nouvelle-Aquitaine' },
  { id: 'ent_creuse_educonnect', label: 'ENT Creuse (23 — ÉduConnect)', region: 'Nouvelle-Aquitaine' },
  { id: 'ac_rennes', label: 'Toutatice (Bretagne / Rennes)', region: 'Bretagne' },
  { id: 'ent_elyco', label: 'e-lyco (Pays de la Loire)', region: 'Pays de la Loire' },
  { id: 'ac_orleans_tours', label: 'Netocentre (Orléans-Tours)', region: 'Centre-Val de Loire' },
  { id: 'eclat_bfc', label: 'Éclat-BFC (Bourgogne-Franche-Comté)', region: 'Bourgogne-Franche-Comté' },
  { id: 'atrium_sud', label: 'Atrium Sud (Région Sud / PACA)', region: 'PACA' },
  { id: 'cas_agora06', label: 'Agora06 (Alpes-Maritimes)', region: 'PACA' },
  { id: 'ent_var', label: 'MonCollège Var (83)', region: 'PACA' },
  { id: 'cas_kosmos', label: 'Skolengo / Kosmos', region: 'National' },
  { id: 'bordeaux', label: 'ÉduConnect National (HubEduConnect)', region: 'National' },
  { id: 'ac_reunion', label: 'Académie de La Réunion', region: 'Outre-mer' },
  { id: 'neoconnect_guadeloupe', label: 'Néoconnect Guadeloupe', region: 'Outre-mer' },
  { id: 'ent_mayotte', label: 'ENT Mayotte', region: 'Outre-mer' },
];

export interface CasAuthSuccess {
  ok: true;
  casUser: string;
  casSecret: string;
  cookiesHeader: string;
}

export interface CasAuthFailure {
  ok: false;
  reason: 'WAF_BLOCKED' | 'ENT_BAD_CREDENTIALS' | 'CAS_UNSUPPORTED';
  portalHost?: string;
}

export type CasAuthResult = CasAuthSuccess | CasAuthFailure;

// Match pronotepy HEADERS closely for ENT compatibility, while keeping modern fallback awareness
const ENT_UA =
  'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:73.0) Gecko/20100101 Firefox/73.0';
const PRONOTE_MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 PRONOTE Mobile APP Version/2.0.11';

function isBlockedCasHost(hostname: string): boolean {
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
  const ipVer = net.isIP(lower);
  if (ipVer === 4) {
    const p = lower.split('.').map(Number);
    if (p[0] === 127 || p[0] === 10 || p[0] === 0) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
  } else if (ipVer === 6) {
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

function assertSafeExternalUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Unsupported protocol in CAS flow');
  }
  if (isBlockedCasHost(parsed.hostname)) {
    throw new Error('Blocked private host in CAS flow');
  }
  return parsed;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&#x2F;/g, (m) => (m === '&#x2F;' ? '/' : "'"))
    .replace(/&#x3D;/gi, '=');
}

interface ParsedInput {
  name: string;
  type: string;
  value: string;
  id: string;
  options?: string[];
}

interface ParsedForm {
  action: string;
  method: string;
  id: string;
  className: string;
  inputs: ParsedInput[];
}

function extractAttr(tag: string, attr: string): string {
  const re = new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return decodeHtmlEntities(m?.[1] ?? m?.[2] ?? m?.[3] ?? '');
}

function parseForms(html: string): ParsedForm[] {
  const forms: ParsedForm[] = [];
  const formRe = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let match: RegExpExecArray | null;
  while ((match = formRe.exec(html)) !== null) {
    const attrs = match[1];
    const body = match[2];
    const action = extractAttr(attrs, 'action');
    const method = (extractAttr(attrs, 'method') || 'GET').toUpperCase();
    const id = extractAttr(attrs, 'id');
    const className = extractAttr(attrs, 'class');
    const inputs: ParsedInput[] = [];

    const inputRe = /<(?:input|button)\b([^>]*)>/gi;
    let inMatch: RegExpExecArray | null;
    while ((inMatch = inputRe.exec(body)) !== null) {
      const inAttrs = inMatch[1];
      const name = extractAttr(inAttrs, 'name');
      if (!name) continue;
      inputs.push({
        name,
        type: (extractAttr(inAttrs, 'type') || 'text').toLowerCase(),
        value: extractAttr(inAttrs, 'value'),
        id: extractAttr(inAttrs, 'id'),
      });
    }

    const selectRe = /<select\b([^>]*)>([\s\S]*?)<\/select>/gi;
    let selMatch: RegExpExecArray | null;
    while ((selMatch = selectRe.exec(body)) !== null) {
      const selAttrs = selMatch[1];
      const selBody = selMatch[2];
      const name = extractAttr(selAttrs, 'name');
      if (!name) continue;
      const options: string[] = [];
      const optRe = /<option\b([^>]*)>/gi;
      let optMatch: RegExpExecArray | null;
      while ((optMatch = optRe.exec(selBody)) !== null) {
        const v = extractAttr(optMatch[1], 'value');
        if (v) options.push(v);
      }
      inputs.push({
        name,
        type: 'select',
        value: options[0] || '',
        id: extractAttr(selAttrs, 'id'),
        options,
      });
    }

    forms.push({ action, method, id, className, inputs });
  }
  return forms;
}

function extractStartCasCredentials(html: string): { casUser: string; casSecret: string } | null {
  const cleaned = html.replace(/\);\s*\}\s*catch/g, ')}catch');
  const match = cleaned.match(/Start\s*\((\{[\s\S]*?\})\)/);
  if (!match) return null;
  try {
    const normalized = match[1]
      .replace(/\s+/g, '')
      .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, '"$2":')
      .replace(/'/g, '"');
    const obj = JSON.parse(normalized) as Record<string, unknown>;
    if (obj.e !== undefined && obj.f !== undefined && String(obj.f).length > 0) {
      return {
        casUser: String(obj.e),
        casSecret: String(obj.f),
      };
    }
  } catch {
    return null;
  }
  return null;
}

function isWafBlocked(url: string, status: number, html: string): boolean {
  const host = new URL(url).hostname.toLowerCase();
  if (host.includes('assistance.phm.education.gouv.fr')) return true;
  if (host.startsWith('error.atrium-sud.fr')) return true;
  if (
    html.includes('Accès perturbé') ||
    html.includes('The URL you requested has been blocked') ||
    html.includes('Request rejected') ||
    html.includes('Just a moment...') ||
    html.includes('cf-browser-verification') ||
    html.includes('Attention Required! | Cloudflare')
  ) {
    return true;
  }
  if (
    (status === 403 || status === 500 || status === 503) &&
    (host.includes('educonnect') ||
      host.includes('monbureaunumerique') ||
      host.includes('lyceeconnecte') ||
      host.includes('atrium-sud'))
  ) {
    return true;
  }
  return false;
}

class SimpleCookieJar {
  private cookies = new Map<string, Map<string, string>>();

  store(urlStr: string, setCookies: string[]) {
    const host = new URL(urlStr).hostname.toLowerCase();
    for (const sc of setCookies) {
      const parts = sc.split(';').map((p) => p.trim());
      const [first, ...attrs] = parts;
      const eq = first.indexOf('=');
      if (eq <= 0) continue;
      const name = first.slice(0, eq).trim();
      const val = first.slice(eq + 1).trim();
      let domain = host;
      for (const a of attrs) {
        if (a.toLowerCase().startsWith('domain=')) {
          domain = a.slice(7).trim().replace(/^\./, '').toLowerCase() || host;
        }
      }
      if (!this.cookies.has(domain)) {
        this.cookies.set(domain, new Map());
      }
      if (!val || val === '""') {
        this.cookies.get(domain)!.delete(name);
      } else {
        this.cookies.get(domain)!.set(name, val);
      }
    }
  }

  headerFor(urlStr: string): string {
    const host = new URL(urlStr).hostname.toLowerCase();
    const pairs: string[] = [];
    for (const [domain, jar] of this.cookies.entries()) {
      if (host === domain || host.endsWith(`.${domain}`)) {
        for (const [k, v] of jar.entries()) {
          pairs.push(`${k}=${v}`);
        }
      }
    }
    return pairs.join('; ');
  }

  getCookie(urlStr: string, name: string): string | undefined {
    const host = new URL(urlStr).hostname.toLowerCase();
    for (const [domain, jar] of this.cookies.entries()) {
      if (host === domain || host.endsWith(`.${domain}`)) {
        if (jar.has(name)) return jar.get(name);
      }
    }
    return undefined;
  }
}

interface HttpResult {
  finalUrl: string;
  status: number;
  html: string;
  wafBlocked?: boolean;
  networkError?: string;
}

async function fetchWithJar(
  jar: SimpleCookieJar,
  urlStr: string,
  opts: {
    method?: 'GET' | 'POST';
    body?: string;
    contentType?: string;
    userAgent?: string;
    maxRedirects?: number;
  } = {}
): Promise<HttpResult> {
  let currentUrl = urlStr;
  let method: 'GET' | 'POST' = opts.method || 'GET';
  let body = opts.body;
  let contentType = opts.contentType;
  const maxRedirects = opts.maxRedirects ?? 8;
  const ua = opts.userAgent || ENT_UA;
  const deadline = Date.now() + 12000;

  for (let i = 0; i <= maxRedirects; i++) {
    const remaining = deadline - Date.now();
    if (remaining <= 400) {
      return { finalUrl: currentUrl, status: 0, html: '', wafBlocked: true, networkError: 'DEADLINE_EXCEEDED' };
    }
    const parsedUrl = assertSafeExternalUrl(currentUrl);
    const cookieHeader = jar.headerFor(currentUrl);
    let res: globalThis.Response;
    try {
      res = await fetch(currentUrl, {
        method,
        redirect: 'manual',
        signal: AbortSignal.timeout(Math.min(4500, remaining)),
        headers: {
          'User-Agent': ua,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
          'Accept-Language': 'fr-FR,fr;q=0.9',
          ...(contentType ? { 'Content-Type': contentType } : {}),
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
        ...(method === 'POST' && body !== undefined ? { body } : {}),
      });
    } catch (err) {
      const e = err as { name?: string; cause?: { code?: string }; message?: string };
      const code = e?.cause?.code;
      if (
        code === 'ECONNRESET' ||
        code === 'ETIMEDOUT' ||
        e?.name === 'TimeoutError' ||
        e?.name === 'AbortError'
      ) {
        return { finalUrl: currentUrl, status: 0, html: '', wafBlocked: true, networkError: code || e.name };
      }
      return {
        finalUrl: currentUrl,
        status: 0,
        html: '',
        networkError: err instanceof Error ? err.message : 'FETCH_ERROR',
      };
    }

    const setCookies =
      typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    if (setCookies.length > 0) {
      jar.store(currentUrl, setCookies);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) {
        return { finalUrl: currentUrl, status: res.status, html: '' };
      }
      const nextUrl = new URL(loc, currentUrl).toString();
      const nextHost = new URL(nextUrl).hostname.toLowerCase();
      if (
        nextHost.includes('assistance.phm.education.gouv.fr') ||
        nextHost.startsWith('error.atrium-sud.fr')
      ) {
        return { finalUrl: nextUrl, status: res.status, html: '', wafBlocked: true };
      }
      currentUrl = nextUrl;
      method = 'GET';
      body = undefined;
      contentType = undefined;
      continue;
    }

    const html = await res.text();
    const blocked = isWafBlocked(parsedUrl.toString(), res.status, html);
    return {
      finalUrl: currentUrl,
      status: res.status,
      html,
      wafBlocked: blocked,
    };
  }

  return { finalUrl: currentUrl, status: 310, html: '' };
}

function pickWayfChoice(input: ParsedInput): string | null {
  const candidates = input.options && input.options.length > 0 ? input.options : [input.value];
  const preferred =
    candidates.find((v) => /parent_eleve|eleveparent|edu/i.test(v)) ||
    candidates.find((v) => /eleve|parent|ats/i.test(v));
  return preferred || null;
}

/**
 * Generic form solver inspired by pronotepy.ent:
 * handles SAML auto-submit, WAYF choice, Keycloak, CAS, Simple Auth, EduConnect & OpenENT NG.
 */
async function solveInteractiveFlow(
  jar: SimpleCookieJar,
  startUrl: string,
  pronoteHost: string,
  username: string,
  password: string,
  options: {
    expectPronoteReturn: boolean;
    preferUserAgent?: string;
    openEntNgFallbackDomain?: string;
  }
): Promise<
  | { ok: true; casUser?: string; casSecret?: string; doneAuth?: boolean }
  | { ok: false; reason: 'WAF_BLOCKED' | 'ENT_BAD_CREDENTIALS' | 'CAS_UNSUPPORTED'; portalHost?: string }
> {
  let currentUrl = startUrl;
  let method: 'GET' | 'POST' = 'GET';
  let body: string | undefined;
  let contentType: string | undefined;
  const submittedLoginUrls = new Set<string>();
  let submittedCredsCount = 0;

  for (let hop = 0; hop < 14; hop++) {
    const res = await fetchWithJar(jar, currentUrl, {
      method,
      body,
      contentType,
      userAgent: options.preferUserAgent || ENT_UA,
      maxRedirects: 6,
    });

    const parsedUrl = new URL(res.finalUrl);
    if (res.wafBlocked) {
      if (options.openEntNgFallbackDomain && submittedCredsCount === 0) {
        const ngRes = await runOpenEntNgLogin(
          jar,
          `${options.openEntNgFallbackDomain.replace(/\/$/, '')}/auth/login`,
          username,
          password
        );
        if (ngRes.ok) return { ok: true, doneAuth: true };
        if (ngRes.reason === 'ENT_BAD_CREDENTIALS') return ngRes;
      }
      return { ok: false, reason: 'WAF_BLOCKED', portalHost: parsedUrl.hostname };
    }

    if (res.networkError) {
      return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: parsedUrl.hostname };
    }

    // Reached Pronote page?
    if (parsedUrl.hostname.toLowerCase() === pronoteHost && parsedUrl.pathname.includes('mobile.')) {
      const creds = extractStartCasCredentials(res.html);
      if (creds) {
        return { ok: true, casUser: creds.casUser, casSecret: creds.casSecret };
      }
      return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: parsedUrl.hostname };
    }

    // Check OpenENT NG SPA (/auth/login)
    const forms = parseForms(res.html);
    if (
      parsedUrl.pathname.includes('/auth/login') &&
      (forms.length === 0 ||
        res.html.includes('ng-app.js') ||
        res.html.includes('Edifice') ||
        res.html.includes('/auth/public/'))
    ) {
      const formKey = `${parsedUrl.origin}/auth/login`;
      if (submittedLoginUrls.has(formKey)) {
        return { ok: false, reason: 'ENT_BAD_CREDENTIALS', portalHost: parsedUrl.hostname };
      }
      submittedLoginUrls.add(formKey);
      submittedCredsCount++;
      const cb = parsedUrl.searchParams.get('callback') || parsedUrl.searchParams.get('callBack') || '';
      currentUrl = formKey;
      method = 'POST';
      contentType = 'application/x-www-form-urlencoded';
      body = new URLSearchParams({
        email: username,
        password,
        ...(cb ? { callBack: cb } : {}),
      }).toString();
      continue;
    }

    // If not expecting Pronote return yet (pre-auth on ENT), and we no longer see a login/SAML/WAYF form after submitting creds
    if (
      !options.expectPronoteReturn &&
      submittedCredsCount > 0 &&
      !forms.some((f) => f.inputs.some((i) => i.type === 'password')) &&
      !forms.some((f) => f.inputs.some((i) => i.name === 'SAMLRequest' || i.name === 'SAMLResponse'))
    ) {
      if (/identifiant|mot de passe|incorrect|invalide|échoué|invalid|wrong/i.test(res.html) && res.status === 200) {
        return { ok: false, reason: 'ENT_BAD_CREDENTIALS', portalHost: parsedUrl.hostname };
      }
      return { ok: true, doneAuth: true };
    }

    // 1. Password form (CAS / Keycloak / EduConnect / Simple Auth / OpenENT HTML form)
    const passwordForm = forms.find((f) => f.inputs.some((i) => i.type === 'password'));
    if (passwordForm) {
      const actionUrl = passwordForm.action
        ? new URL(passwordForm.action, res.finalUrl).toString()
        : res.finalUrl;
      const loginKey = `${new URL(actionUrl).origin}${new URL(actionUrl).pathname}`;
      if (submittedLoginUrls.has(loginKey) || submittedCredsCount >= 2) {
        return { ok: false, reason: 'ENT_BAD_CREDENTIALS', portalHost: parsedUrl.hostname };
      }
      submittedLoginUrls.add(loginKey);
      submittedCredsCount++;

      const params = new URLSearchParams();
      let setUser = false;
      let setPass = false;
      for (const inp of passwordForm.inputs) {
        if (inp.type === 'password') {
          params.set(inp.name, password);
          setPass = true;
        } else if (
          inp.type !== 'hidden' &&
          inp.type !== 'submit' &&
          inp.type !== 'checkbox' &&
          inp.type !== 'radio' &&
          /user|login|ident|uid|mail|id|j_username/i.test(inp.name)
        ) {
          params.set(inp.name, username);
          setUser = true;
        } else if (inp.type === 'hidden') {
          params.set(inp.name, inp.value);
        } else if (inp.type === 'submit' && inp.value) {
          params.set(inp.name, inp.value);
        }
      }
      // EduConnect explicit _eventId_proceed
      if (parsedUrl.hostname.includes('educonnect') && !params.has('_eventId_proceed')) {
        params.set('_eventId_proceed', '');
      }
      if (!setUser) {
        const fallbackUser = passwordForm.inputs.find(
          (i) => i.type === 'text' || i.type === 'email'
        );
        if (fallbackUser) {
          params.set(fallbackUser.name, username);
          setUser = true;
        }
      }
      if (!setUser || !setPass) {
        return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: parsedUrl.hostname };
      }

      currentUrl = actionUrl;
      method = passwordForm.method === 'POST' ? 'POST' : 'GET';
      if (method === 'POST') {
        contentType = 'application/x-www-form-urlencoded';
        body = params.toString();
      } else {
        const u = new URL(actionUrl);
        params.forEach((v, k) => u.searchParams.set(k, v));
        currentUrl = u.toString();
        body = undefined;
        contentType = undefined;
      }
      continue;
    }

    // 2. SAML auto-submit form
    const samlForm = forms.find((f) =>
      f.inputs.some((i) => i.name === 'SAMLRequest' || i.name === 'SAMLResponse')
    );
    if (samlForm) {
      const actionUrl = samlForm.action
        ? new URL(samlForm.action, res.finalUrl).toString()
        : res.finalUrl;
      const params = new URLSearchParams();
      for (const inp of samlForm.inputs) {
        params.set(inp.name, inp.value);
      }
      currentUrl = actionUrl;
      method = 'POST';
      contentType = 'application/x-www-form-urlencoded';
      body = params.toString();
      continue;
    }

    // 3. WAYF / IdP selection form
    const wayfForm = forms.find((f) =>
      f.inputs.some((i) => i.name === 'selection' || i.name === 'entityID')
    );
    if (wayfForm) {
      const actionUrl = wayfForm.action
        ? new URL(wayfForm.action, res.finalUrl).toString()
        : res.finalUrl;
      const params = new URLSearchParams();
      const targetInp = wayfForm.inputs.find(
        (i) => i.name === 'selection' || i.name === 'entityID'
      );
      const chosen = targetInp ? pickWayfChoice(targetInp) : null;
      if (!targetInp || !chosen) {
        return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: parsedUrl.hostname };
      }
      for (const inp of wayfForm.inputs) {
        if (inp.type === 'hidden') {
          params.set(inp.name, inp.value);
        }
      }
      params.set(targetInp.name, chosen);
      const submitBtn = wayfForm.inputs.find((i) => i.type === 'submit');
      if (submitBtn) {
        params.set(submitBtn.name, submitBtn.value || 'Valider');
      }
      currentUrl = actionUrl;
      method = wayfForm.method === 'POST' ? 'POST' : 'GET';
      if (method === 'POST') {
        contentType = 'application/x-www-form-urlencoded';
        body = params.toString();
      } else {
        const u = new URL(actionUrl);
        params.forEach((v, k) => u.searchParams.set(k, v));
        currentUrl = u.toString();
        body = undefined;
        contentType = undefined;
      }
      continue;
    }

    // 4. Direct link to EduConnect / student SSO on a WAYF HTML page
    const eduHrefMatch = res.html.match(/href\s*=\s*["']([^"']*(?:educonnect|selection=)[^"']*)["']/i);
    if (eduHrefMatch) {
      currentUrl = new URL(decodeHtmlEntities(eduHrefMatch[1]), res.finalUrl).toString();
      method = 'GET';
      body = undefined;
      contentType = undefined;
      continue;
    }

    if (submittedCredsCount > 0) {
      if (/identifiant|mot de passe|incorrect|invalide|échoué|invalid/i.test(res.html)) {
        return { ok: false, reason: 'ENT_BAD_CREDENTIALS', portalHost: parsedUrl.hostname };
      }
    }

    return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: parsedUrl.hostname };
  }

  return { ok: false, reason: 'CAS_UNSUPPORTED' };
}

/** pronotepy _open_ent_ng */
async function runOpenEntNgLogin(
  jar: SimpleCookieJar,
  loginUrl: string,
  username: string,
  password: string
): Promise<{ ok: true } | CasAuthFailure> {
  // Warm up GET first (captures CSRF/CF cookies if any, and handles ent77 redirect form)
  const getRes = await fetchWithJar(jar, loginUrl, { maxRedirects: 4 });
  if (getRes.wafBlocked) {
    return { ok: false, reason: 'WAF_BLOCKED', portalHost: new URL(loginUrl).hostname };
  }
  const forms = parseForms(getRes.html);
  const emailForm = forms.find((f) => f.inputs.some((i) => i.name === 'email' || i.type === 'password'));
  const postUrl = emailForm?.action
    ? new URL(emailForm.action, getRes.finalUrl).toString()
    : `${new URL(getRes.finalUrl).origin}/auth/login`;

  const params = new URLSearchParams({
    email: username,
    password,
  });
  if (emailForm) {
    for (const inp of emailForm.inputs) {
      if (inp.type === 'hidden' && inp.name && !params.has(inp.name)) {
        params.set(inp.name, inp.value);
      }
    }
  }

  const postRes = await fetchWithJar(jar, postUrl, {
    method: 'POST',
    contentType: 'application/x-www-form-urlencoded',
    body: params.toString(),
    maxRedirects: 5,
  });
  if (postRes.wafBlocked) {
    return { ok: false, reason: 'WAF_BLOCKED', portalHost: new URL(postUrl).hostname };
  }
  if (postRes.networkError) {
    return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: new URL(postUrl).hostname };
  }
  if (postRes.finalUrl.includes('login')) {
    return { ok: false, reason: 'ENT_BAD_CREDENTIALS', portalHost: new URL(postUrl).hostname };
  }
  return { ok: true };
}

/** Exact pronotepy ENT connector URLs */
const CONNECTOR_URLS: Record<string, { type: 'open_ng' | 'open_ng_edu' | 'cas' | 'cas_edu' | 'simple' | 'wayf' | 'hubedu' | 'rennes'; url: string; providerId?: string }> = {
  // OpenENT NG direct
  ent77: { type: 'open_ng', url: 'https://ent.seine-et-marne.fr/auth/login' },
  ent_ecollege78: { type: 'open_ng', url: 'https://ent.ecollege78.fr/auth/login' },
  ent_essonne: { type: 'open_ng', url: 'https://www.moncollege-ent.essonne.fr/auth/login' },
  ent_mayotte: { type: 'open_ng', url: 'https://mayotte.opendigitaleducation.com/auth/login' },
  neoconnect_guadeloupe: { type: 'open_ng', url: 'https://neoconnect.opendigitaleducation.com/auth/login' },
  paris_classe_numerique: { type: 'open_ng', url: 'https://ent.parisclassenumerique.fr/auth/login' },
  lyceeconnecte_aquitaine: { type: 'open_ng', url: 'https://mon.lyceeconnecte.fr/auth/login' },

  // OpenENT NG with EduConnect + direct fallback (_open_ent_ng_edu)
  ent_94: {
    type: 'open_ng_edu',
    url: 'https://ent94.opendigitaleducation.com',
    providerId: 'urn:fi:ent:prod-cd94-edu:1.0',
  },
  ent_hdf: { type: 'open_ng_edu', url: 'https://enthdf.fr' },
  ent_var: {
    type: 'open_ng_edu',
    url: 'https://moncollege-ent.var.fr',
    providerId: 'urn:fi:ent:prod-cd83-edu:1.0',
  },
  l_normandie: { type: 'open_ng_edu', url: 'https://ent.l-educdenormandie.fr' },
  lyceeconnecte_edu: { type: 'open_ng_edu', url: 'https://mon.lyceeconnecte.fr' },

  // CAS direct
  monlycee_idf: { type: 'cas', url: 'https://auth.monlycee.net/cas/login' },
  cas_arsene76: { type: 'cas', url: 'https://cas.arsene76.fr/login?selection=ATS_parent_eleve' },
  cas_ent27: { type: 'cas', url: 'https://cas.ent27.fr/login?selection=ATS_parent_eleve' },
  cas_kosmos: { type: 'cas', url: 'https://cas.skolengo.com/login' },
  ent_creuse: { type: 'cas', url: 'https://cas.entcreuse.fr/login?selection=ATS_parent_eleve' },
  occitanie_montpellier: { type: 'cas', url: 'https://cas.mon-ent-occitanie.fr/login?selection=CSES-ENT_parent_eleve' },
  val_doise: { type: 'cas', url: 'https://cas.moncollege.valdoise.fr/login?selection=eleveparent' },

  // CAS with EduConnect
  val_de_marne: { type: 'cas_edu', url: 'https://cas.moncollege.valdemarne.fr/login?selection=EDU_parent_eleve' },
  cas_cybercolleges42_edu: { type: 'cas_edu', url: 'https://cas.cybercolleges42.fr/login?selection=EDU_parent_eleve&service=' },
  ecollege_haute_garonne_edu: { type: 'cas_edu', url: 'https://cas.ecollege.haute-garonne.fr/login?selection=EDU_parent_eleve&service=' },
  ac_orleans_tours: { type: 'cas_edu', url: 'https://ent.netocentre.fr/cas/login?token=ce8ae867a0accc0b7577fcc340bb99f4&idpId=parentEleveEN-IdP' },
  ac_poitiers: { type: 'cas_edu', url: 'https://sp-ts.ac-poitiers.fr/dispatcher/index2.php' },
  ac_reunion: { type: 'cas_edu', url: 'https://sso.ac-reunion.fr/saml/discovery/?idp_ident=https://educonnect.education.gouv.fr/idp' },
  cas_agora06: { type: 'cas_edu', url: 'https://cas.agora06.fr/login?selection=EDU&service=' },
  cas_seinesaintdenis_edu: { type: 'cas_edu', url: 'https://cas.webcollege.seinesaintdenis.fr/login?selection=EDU_parent_eleve&service=' },
  cas_arsene76_edu: { type: 'cas_edu', url: 'https://cas.arsene76.fr/login?selection=EDU_parent_eleve&service=' },
  eclat_bfc: { type: 'cas_edu', url: 'https://cas.eclat-bfc.fr/login?selection=EDU&service=' },
  ent_auvergnerhonealpe: { type: 'cas_edu', url: 'https://cas.ent.auvergnerhonealpes.fr/login?selection=EDU&service=' },
  laclasse_educonnect: { type: 'cas_edu', url: 'https://www.laclasse.com/sso/educonnect' },
  monbureaunumerique: { type: 'cas_edu', url: 'https://cas.monbureaunumerique.fr/login?selection=EDU&service=' },
  occitanie_montpellier_educonnect: { type: 'cas_edu', url: 'https://cas.mon-ent-occitanie.fr/login?selection=MONT-EDU_parent_eleve&service=' },
  occitanie_toulouse_edu: { type: 'cas_edu', url: 'https://cas.mon-ent-occitanie.fr/login?selection=TOULO-EDU_parent_eleve&service=' },
  ent_creuse_educonnect: { type: 'cas_edu', url: 'https://cas.entcreuse.fr/login?selection=EDU' },

  // Simple Auth / WAYF / HubEduConnect / Toutatice
  atrium_sud: { type: 'simple', url: 'https://www.atrium-sud.fr/connexion/login' },
  laclasse_lyon: { type: 'simple', url: 'https://www.laclasse.com/sso/login' },
  ent_elyco: { type: 'wayf', url: 'https://cas3.e-lyco.fr' },
  ac_rennes: { type: 'rennes', url: 'https://www.toutatice.fr/portail/auth/MonEspace' },
  bordeaux: { type: 'hubedu', url: 'https://hubeduconnect.index-education.net/EduConnect/cas/login' },
};

export function inferEntIdFromCasUrl(casUrl?: string | null): string | null {
  if (!casUrl) return null;
  const lower = casUrl.toLowerCase();
  if (lower.includes('monlycee.net') || lower.includes('iledefrance.fr')) return 'monlycee_idf';
  if (lower.includes('parisclassenumerique.fr')) return 'paris_classe_numerique';
  if (lower.includes('enthdf.fr')) return 'ent_hdf';
  if (lower.includes('seine-et-marne.fr')) return 'ent77';
  if (lower.includes('ecollege78.fr')) return 'ent_ecollege78';
  if (lower.includes('essonne.fr')) return 'ent_essonne';
  if (lower.includes('ent94.')) return 'ent_94';
  if (lower.includes('valdemarne.fr')) return 'val_de_marne';
  if (lower.includes('seinesaintdenis.fr')) return 'cas_seinesaintdenis_edu';
  if (lower.includes('valdoise.fr')) return 'val_doise';
  if (lower.includes('l-educdenormandie.fr')) return 'l_normandie';
  if (lower.includes('arsene76.fr')) return 'cas_arsene76';
  if (lower.includes('ent27.fr')) return 'cas_ent27';
  if (lower.includes('auvergnerhonealpes.fr')) return 'ent_auvergnerhonealpe';
  if (lower.includes('laclasse.com')) return 'laclasse_lyon';
  if (lower.includes('cybercolleges42.fr')) return 'cas_cybercolleges42_edu';
  if (lower.includes('monbureaunumerique.fr')) return 'monbureaunumerique';
  if (lower.includes('mon-ent-occitanie.fr')) return 'occitanie_montpellier';
  if (lower.includes('haute-garonne.fr')) return 'ecollege_haute_garonne_edu';
  if (lower.includes('lyceeconnecte.fr')) return 'lyceeconnecte_aquitaine';
  if (lower.includes('ac-poitiers.fr')) return 'ac_poitiers';
  if (lower.includes('entcreuse.fr')) return 'ent_creuse';
  if (lower.includes('toutatice.fr')) return 'ac_rennes';
  if (lower.includes('e-lyco.fr')) return 'ent_elyco';
  if (lower.includes('netocentre.fr')) return 'ac_orleans_tours';
  if (lower.includes('eclat-bfc.fr')) return 'eclat_bfc';
  if (lower.includes('atrium-sud.fr')) return 'atrium_sud';
  if (lower.includes('agora06.fr')) return 'cas_agora06';
  if (lower.includes('var.fr')) return 'ent_var';
  if (lower.includes('skolengo.com') || lower.includes('kosmoseducation.com')) return 'cas_kosmos';
  if (lower.includes('ac-reunion.fr')) return 'ac_reunion';
  if (lower.includes('hubeduconnect')) return 'bordeaux';
  return null;
}

export async function attemptCasEntLogin(
  pronoteBaseUrl: string,
  space: 'eleve' | 'parent' | 'professeur',
  username: string,
  password: string,
  entId = 'auto'
): Promise<CasAuthResult> {
  const baseObj = assertSafeExternalUrl(pronoteBaseUrl);
  const pronoteHost = baseObj.hostname.toLowerCase();
  const jar = new SimpleCookieJar();
  const cleanBase = pronoteBaseUrl.replace(/\/$/, '');
  const pronoteEntryUrl = `${cleanBase}/mobile.${space}.html?fd=1`;

  const finishOnPronote = async (): Promise<CasAuthResult> => {
    const res = await fetchWithJar(jar, pronoteEntryUrl, {
      userAgent: PRONOTE_MOBILE_UA,
      maxRedirects: 12,
    });
    if (res.wafBlocked) {
      return { ok: false, reason: 'WAF_BLOCKED', portalHost: new URL(res.finalUrl).hostname };
    }
    const parsedUrl = new URL(res.finalUrl);
    if (parsedUrl.hostname.toLowerCase() === pronoteHost) {
      const creds = extractStartCasCredentials(res.html);
      if (creds) {
        return {
          ok: true,
          casUser: creds.casUser,
          casSecret: creds.casSecret,
          cookiesHeader: jar.headerFor(pronoteEntryUrl),
        };
      }
      return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: parsedUrl.hostname };
    }
    // If CAS still intercepted the Pronote URL, solve interactively from there
    const interactive = await solveInteractiveFlow(jar, res.finalUrl, pronoteHost, username, password, {
      expectPronoteReturn: true,
      preferUserAgent: ENT_UA,
    });
    if (interactive.ok && interactive.casUser && interactive.casSecret) {
      return {
        ok: true,
        casUser: interactive.casUser,
        casSecret: interactive.casSecret,
        cookiesHeader: jar.headerFor(pronoteEntryUrl),
      };
    }
    if (!interactive.ok) return interactive;
    return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: parsedUrl.hostname };
  };

  // Explicit pronotepy.ent connector selected (or matched)
  const connector = entId && entId !== 'auto' && entId !== 'direct' ? CONNECTOR_URLS[entId] : undefined;
  if (connector) {
    if (connector.type === 'open_ng') {
      const ngRes = await runOpenEntNgLogin(jar, connector.url, username, password);
      if (!ngRes.ok) return ngRes;
      return finishOnPronote();
    }

    if (connector.type === 'open_ng_edu') {
      const domain = connector.url.replace(/\/$/, '');
      const providerId = connector.providerId || `${domain}/auth/saml/metadata/idp.xml`;
      const eduUrl = `https://educonnect.education.gouv.fr/idp/profile/SAML2/Unsolicited/SSO?providerId=${encodeURIComponent(
        providerId
      )}`;
      const flowRes = await solveInteractiveFlow(jar, eduUrl, pronoteHost, username, password, {
        expectPronoteReturn: false,
        openEntNgFallbackDomain: domain,
      });
      if (!flowRes.ok) return flowRes;
      return finishOnPronote();
    }

    if (connector.type === 'hubedu') {
      const hubUrl = `${connector.url}?service=${encodeURIComponent(
        `${cleanBase}/${space}.html`
      )}`;
      const flowRes = await solveInteractiveFlow(jar, hubUrl, pronoteHost, username, password, {
        expectPronoteReturn: false,
      });
      if (!flowRes.ok) return flowRes;
      return finishOnPronote();
    }

    if (connector.type === 'wayf') {
      const domain = connector.url.replace(/\/$/, '');
      const params = new URLSearchParams({
        entityID: `${domain}/shibboleth`,
        returnX: `${domain}/Shibboleth.sso/Login`,
        returnIDParam: 'entityID',
        action: 'selection',
        origin: 'https://educonnect.education.gouv.fr/idp',
      });
      const flowRes = await solveInteractiveFlow(
        jar,
        `${domain}/discovery/WAYF?${params.toString()}`,
        pronoteHost,
        username,
        password,
        { expectPronoteReturn: false }
      );
      if (!flowRes.ok) return flowRes;
      return finishOnPronote();
    }

    // CAS / CAS_EDU / Simple Auth / Toutatice
    const startTarget = connector.url.includes('service=')
      ? connector.url.replace(/service=$/, `service=${encodeURIComponent(`${cleanBase}/${space}.html`)}`)
      : connector.url;
    const flowRes = await solveInteractiveFlow(jar, startTarget, pronoteHost, username, password, {
      expectPronoteReturn: false,
    });
    if (!flowRes.ok) return flowRes;
    return finishOnPronote();
  }

  // Automatic CAS flow: hit Pronote entry page and follow CAS/ENT redirect
  const flowRes = await solveInteractiveFlow(jar, pronoteEntryUrl, pronoteHost, username, password, {
    expectPronoteReturn: true,
    preferUserAgent: ENT_UA,
  });
  if (flowRes.ok && flowRes.casUser && flowRes.casSecret) {
    return {
      ok: true,
      casUser: flowRes.casUser,
      casSecret: flowRes.casSecret,
      cookiesHeader: jar.headerFor(pronoteEntryUrl),
    };
  }
  if (!flowRes.ok) return flowRes;
  return { ok: false, reason: 'CAS_UNSUPPORTED', portalHost: pronoteHost };
}
