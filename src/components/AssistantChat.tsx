import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Send, Sparkles, Trash2, X } from 'lucide-react';
import { safeReadJson } from '../lib/pronoteApi';
import type { SessionState } from '../types/pronote';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
  error?: boolean;
}

interface AssistantChatProps {
  session: SessionState;
  open: boolean;
  onClose: () => void;
}

const SUGGESTIONS = [
  'Cette semaine y a des profs absents ?',
  'Quels devoirs j’ai pour demain ?',
  'Aide-moi à organiser mes devoirs de la semaine',
];

const MAX_IMAGES = 3;

/** Réduit l'image (max 1280px, JPEG) pour rester sous les limites de l'API. */
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture impossible'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide'));
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas indisponible'));
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function renderInline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

function RichText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1">
      {lines.map((line, i) => {
        const t = line.trim();
        if (!t) return <div key={i} className="h-1.5" />;
        const bullet = t.match(/^[-*•]\s+(.*)$/);
        if (bullet) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span>•</span>
              <span>{renderInline(bullet[1])}</span>
            </div>
          );
        }
        const heading = t.match(/^#{1,4}\s+(.*)$/);
        if (heading) return <div key={i} className="font-bold">{renderInline(heading[1])}</div>;
        return <div key={i}>{renderInline(t)}</div>;
      })}
    </div>
  );
}

export const AssistantChat: React.FC<AssistantChatProps> = ({ session, open, onClose }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const offline = session.offlineMode || !session.sessionToken;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) setTimeout(() => textareaRef.current?.focus(), 150);
  }, [open]);

  const addFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    const room = MAX_IMAGES - pendingImages.length;
    const converted: string[] = [];
    for (const f of list.slice(0, Math.max(0, room))) {
      try {
        converted.push(await compressImage(f));
      } catch {
        /* ignore */
      }
    }
    if (converted.length) setPendingImages((p) => [...p, ...converted]);
  };

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if ((!text && !pendingImages.length) || loading || offline) return;

    const userMsg: ChatMessage = {
      role: 'user',
      content: text || 'Regarde cette image et aide-moi.',
      images: pendingImages.length ? pendingImages : undefined,
    };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput('');
    setPendingImages([]);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.sessionToken}`,
        },
        body: JSON.stringify({
          userName: session.activeResource?.name || session.user?.name,
          messages: next
            .filter((m) => !m.error)
            .map((m) => ({ role: m.role, content: m.content, images: m.images })),
        }),
      });
      const data = await safeReadJson<{ reply?: string; error?: string }>(res);
      if (!res.ok || !data.reply) throw new Error(data.error || `Erreur (${res.status})`);
      setMessages((m) => [...m, { role: 'assistant', content: data.reply! }]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Une erreur est survenue.',
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 sm:p-4 backdrop-blur-xs">
      <div className="theme-surface theme-border w-full sm:max-w-xl h-[92vh] sm:h-[80vh] rounded-t-3xl sm:rounded-2xl border shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="theme-border border-b px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="theme-accent-bg h-9 w-9 rounded-xl flex items-center justify-center shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm">HMD</div>
              <div className="theme-muted text-[11px] truncate">Connaît ton emploi du temps et tes devoirs</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="theme-surface-alt rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Effacer la conversation"
                title="Nouvelle conversation"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="theme-surface-alt rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {messages.length === 0 && (
            <div className="text-center pt-6 pb-2">
              <div className="theme-accent-bg h-14 w-14 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <Sparkles className="h-6 w-6" />
              </div>
              <p className="font-display font-bold text-base">Pose-moi une question</p>
              <p className="theme-muted text-xs mt-1 mb-4">
                Profs absents, devoirs, organisation… tu peux aussi envoyer une photo d’exercice.
              </p>
              <div className="flex flex-col gap-2 items-stretch">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={offline}
                    onClick={() => send(s)}
                    className="theme-surface-alt theme-border rounded-xl border px-3.5 py-2.5 text-sm font-medium text-left hover:opacity-80 disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'theme-accent-bg rounded-br-md'
                    : m.error
                      ? 'bg-red-500/15 text-red-500 rounded-bl-md'
                      : 'theme-surface-alt rounded-bl-md'
                }`}
              >
                {m.images && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {m.images.map((src, k) => (
                      <img key={k} src={src} alt="" className="h-24 w-24 object-cover rounded-lg" />
                    ))}
                  </div>
                )}
                <RichText text={m.content} />
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="theme-surface-alt rounded-2xl rounded-bl-md px-4 py-3 flex gap-1.5">
                {[0, 1, 2].map((d) => (
                  <span
                    key={d}
                    className="h-2 w-2 rounded-full theme-accent-bg animate-bounce"
                    style={{ animationDelay: `${d * 150}ms` }}
                  />
                ))}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input */}
        <div className="theme-border border-t p-3">
          {offline && (
            <p className="text-[11px] text-amber-500 font-semibold mb-2">
              HMD a besoin d’une connexion à Pronote : indisponible en mode hors-ligne.
            </p>
          )}
          {pendingImages.length > 0 && (
            <div className="flex gap-2 mb-2 overflow-x-auto">
              {pendingImages.map((src, i) => (
                <div key={i} className="relative shrink-0">
                  <img src={src} alt="" className="h-16 w-16 object-cover rounded-lg" />
                  <button
                    type="button"
                    onClick={() => setPendingImages((p) => p.filter((_, k) => k !== i))}
                    className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-black/80 text-white flex items-center justify-center"
                    aria-label="Retirer l’image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={pendingImages.length >= MAX_IMAGES || offline}
              className="theme-surface-alt rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center disabled:opacity-40"
              aria-label="Ajouter une image"
            >
              <ImagePlus className="h-5 w-5" />
            </button>
            <textarea
              ref={textareaRef}
              value={input}
              rows={1}
              onChange={(e) => setInput(e.target.value)}
              onPaste={(e) => {
                const files = Array.from(e.clipboardData.files);
                if (files.length) {
                  e.preventDefault();
                  addFiles(files);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Écris ton message…"
              className="theme-surface-alt theme-border flex-1 resize-none rounded-xl border px-3.5 py-3 text-sm outline-none max-h-32 min-h-[44px]"
            />
            <button
              type="button"
              onClick={() => send()}
              disabled={loading || offline || (!input.trim() && !pendingImages.length)}
              className="theme-accent-bg rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center disabled:opacity-40"
              aria-label="Envoyer"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
