import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import logo from './assets/logo.png';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const KEY = 'hmd_api_base';

function getBase(): string {
  try {
    return (localStorage.getItem(KEY) || '').replace(/\/+$/, '');
  } catch {
    return '';
  }
}

// Redirige tous les appels /api/... vers le serveur choisi (version HTML autonome)
function patchFetch(base: string) {
  if (!base) return;
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api')) {
      return orig(base + input, init);
    }
    return orig(input, init);
  };
}

function ServerSetup({ onDone }: { onDone: (url: string) => void }) {
  const [url, setUrl] = useState('http://localhost:3000');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const test = async () => {
    const clean = url.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(clean)) {
      setError('L’adresse doit commencer par http:// ou https://');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${clean}/api/health`);
      if (!res.ok) throw new Error();
      localStorage.setItem(KEY, clean);
      onDone(clean);
    } catch {
      setError('Serveur injoignable. Vérifie qu’il est lancé (npm run dev) et que l’adresse est correcte.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="theme-canvas min-h-screen flex items-center justify-center p-4">
      <div className="theme-surface theme-border w-full max-w-md rounded-2xl border p-6 shadow-xl">
        <img src={logo} alt="HMD" className="h-14 w-14 rounded-2xl mb-4" />
        <h1 className="font-display text-lg font-bold">Connexion au serveur Pronote+</h1>
        <p className="theme-muted text-xs mt-1 mb-4">
          Indique l’adresse du serveur qui fait le lien avec Pronote et l’IA HMD.
        </p>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && test()}
          placeholder="https://mon-serveur.com"
          className="theme-surface-alt theme-border w-full rounded-xl border px-3.5 py-3 text-sm outline-none"
        />
        {error && <p className="text-red-500 text-xs mt-2">{error}</p>}
        <button
          type="button"
          onClick={test}
          disabled={busy}
          className="theme-accent-bg mt-4 w-full rounded-xl px-4 py-3 text-sm font-semibold min-h-[44px] disabled:opacity-60"
        >
          {busy ? 'Test en cours…' : 'Se connecter au serveur'}
        </button>
      </div>
    </div>
  );
}

function Root() {
  const [base, setBase] = useState(getBase);
  const [ready, setReady] = useState(() => !!getBase() || window.location.protocol !== 'file:');
  if (base) patchFetch(base);

  if (!ready && !base) {
    return (
      <ServerSetup
        onDone={(u) => {
          setBase(u);
          setReady(true);
          window.location.reload();
        }}
      />
    );
  }
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
