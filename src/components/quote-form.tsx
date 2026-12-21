'use client';

import Link from 'next/link';
import { useState } from 'react';

import { submitQuote } from '@/app/actions/shop';
import { ActionForm } from '@/components/action-form';
import { SubmitButton } from '@/components/submit-button';
import { input } from '@/components/ui';

const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const label = 'block text-sm font-semibold';
const EXAMPLES = ['iPhone 12', 'Galaxy A54', 'Redmi Note 12', 'Moto G54'];

type Done = { number?: number | string; min: number | null; max: number | null };

export function QuoteForm({ faults, warrantyDays }: { faults: Record<string, string>; warrantyDays: number }) {
  const [done, setDone] = useState<Done | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [model, setModel] = useState('');

  if (done) {
    return (
      <div className="overflow-hidden rounded-lg border border-zinc-300 bg-white shadow-sm">
        <div className="bg-ink p-6 text-white sm:p-8">
          <p className="font-code text-xs font-bold uppercase tracking-wide text-accent">Orden #{done.number} recibida</p>
          <h2 className="mt-2 font-display text-5xl font-extrabold uppercase leading-none tracking-tight sm:text-6xl">Presupuesto estimado</h2>
          {done.min !== null && done.max !== null ? (
            <p className="mt-4 font-code text-4xl font-bold text-accent sm:text-6xl" data-testid="estimate">
              {done.min === done.max ? fmt.format(done.min) : `${fmt.format(done.min)} – ${fmt.format(done.max)}`}
            </p>
          ) : (
            <p className="mt-4 text-xl font-semibold text-accent">Lo definimos cuando revisemos el equipo.</p>
          )}
          <p className="mt-2 font-code text-xs text-zinc-300">MXN · estimación, no es el precio final</p>
        </div>
        <div className="p-6 sm:p-8">
          <p className="leading-7">
            Orden #{done.number} recibida. Traé el equipo: lo revisamos y te confirmamos el presupuesto final. Seguila en{' '}
            <Link className="font-semibold text-brand underline underline-offset-4" href="/portal">
              Mis pedidos
            </Link>
            .
          </p>
          <p className="mt-4 rounded-md border-l-4 border-accent bg-zinc-50 p-3 text-sm leading-6">
            La reparación tiene {warrantyDays} días de garantía si vuelve a aparecer la misma falla.
          </p>
          <button
            className="mt-6 rounded-md border border-zinc-300 px-4 py-2.5 text-sm font-semibold transition-colors hover:border-brand hover:text-brand"
            onClick={() => {
              setDone(null);
              setFiles([]);
              setModel('');
            }}
            type="button"
          >
            Cotizar otro equipo
          </button>
        </div>
      </div>
    );
  }

  return (
    <ActionForm
      action={submitQuote}
      className="grid gap-5 rounded-lg border border-zinc-300 bg-white p-5 shadow-sm sm:p-8"
      onDone={(o) => {
        const r = (o.result ?? {}) as { number?: number | string; min?: number | null; max?: number | null };
        setDone({ number: r.number, min: r.min ?? null, max: r.max ?? null });
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="q-name">Nombre y apellido</label>
          <input autoComplete="name" className={input} id="q-name" name="name" required />
        </div>
        <div>
          <label className={label} htmlFor="q-phone">Teléfono / WhatsApp</label>
          <input autoComplete="tel" className={input} id="q-phone" inputMode="tel" name="phone" required type="tel" />
        </div>
      </div>
      <div>
        <label className={label} htmlFor="q-email">Correo</label>
        <input autoComplete="email" className={input} id="q-email" name="email" required type="email" />
      </div>

      <div className="grid gap-5 border-t border-dashed border-zinc-300 pt-5 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="q-model">Modelo del celular</label>
          <input
            autoComplete="off"
            className={input}
            id="q-model"
            list="modelos"
            name="model"
            onChange={(e) => setModel(e.target.value)}
            placeholder="Ej.: Galaxy A54"
            required
            value={model}
          />
          <datalist id="modelos">
            {EXAMPLES.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMPLES.map((m) => (
              <button
                className="rounded-sm border border-zinc-300 bg-zinc-50 px-2 py-1 font-code text-xs transition-colors hover:border-brand hover:text-brand"
                key={m}
                onClick={() => setModel(m)}
                type="button"
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={label} htmlFor="q-fault">¿Qué falla tiene?</label>
          <select className={input} defaultValue="" id="q-fault" name="fault" required>
            <option disabled value="">
              Elegí la falla
            </option>
            {Object.entries(faults).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className={label} htmlFor="q-desc">
          Contanos más <span className="font-normal text-zinc-600">(opcional)</span>
        </label>
        <textarea className={input} id="q-desc" name="description" placeholder="Cuándo empezó, si se cayó o se mojó, qué probaste…" rows={3} />
      </div>
      <div>
        <label className={label} htmlFor="q-photos">
          Fotos <span className="font-normal text-zinc-600">(hasta 3, opcional)</span>
        </label>
        <input
          accept="image/*"
          className="mt-1.5 block w-full rounded-md border border-dashed border-zinc-400 bg-zinc-50 p-3 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white hover:border-brand"
          id="q-photos"
          multiple
          name="photos"
          onChange={(e) => setFiles(Array.from(e.target.files ?? []).map((f) => f.name))}
          type="file"
        />
        {files.length > 3 && <p className="mt-1.5 text-sm text-danger">Elegiste {files.length} fotos: enviamos solo las primeras 3.</p>}
        {files.length > 0 && <p className="mt-1.5 break-words font-code text-xs text-zinc-600">{files.slice(0, 3).join(' · ')}</p>}
      </div>
      <SubmitButton
        className="w-full rounded-md bg-brand px-4 py-3.5 text-base font-bold text-white shadow-sm outline-none transition-colors hover:bg-brand-dark focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        pendingText="Calculando tu presupuesto…"
      >
        Ver presupuesto estimado
      </SubmitButton>
    </ActionForm>
  );
}
