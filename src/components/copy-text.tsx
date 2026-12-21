'use client';

import { useState } from 'react';

/** Texto listo para compartir con un botón «Copiar texto». No envía nada por su cuenta. */
export function CopyText({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="space-y-2">
      <textarea readOnly value={text} rows={6} className="w-full rounded-md border border-zinc-300 bg-zinc-50 p-2 font-code text-xs" aria-label="Texto para compartir" />
      <button
        type="button"
        className="min-h-10 rounded-md bg-brand px-4 text-sm font-bold text-white hover:bg-brand-dark"
        onClick={async () => {
          try { await navigator.clipboard.writeText(text); setOk(true); } catch { /* el texto queda seleccionable arriba */ }
        }}
      >
        {ok ? 'Copiado' : 'Copiar texto'}
      </button>
    </div>
  );
}
