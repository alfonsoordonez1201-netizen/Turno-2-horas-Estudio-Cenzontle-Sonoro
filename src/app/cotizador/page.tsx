import type { Metadata } from 'next';

import { QuoteForm } from '@/components/quote-form';
import { FAULTS, WARRANTY_DAYS } from '@/lib/shop/core';

export const metadata: Metadata = {
  title: 'Cotizar reparación',
  description: 'Contanos el modelo y la falla de tu celular y recibí al instante un presupuesto estimado. 30 días de garantía en la misma falla.',
};

export default function Cotizador() {
  return (
    <main className="bg-grid">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1fr_1.15fr] lg:gap-12">
        <div className="min-w-0">
          <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-6xl">
            Contanos el modelo y la falla
          </h1>
          <p className="mt-4 max-w-prose text-lg leading-7 text-zinc-700">
            Con el modelo, la falla y un par de fotos te mostramos un presupuesto estimado en el momento. Es una estimación: el precio final lo confirmamos cuando revisamos el equipo en el taller.
          </p>

          <ol className="mt-8 grid gap-4">
            {[
              ['Contanos', 'Modelo, falla y fotos si las tenés.'],
              ['Recibís el estimado', 'Un rango de precio, con orden numerada.'],
              ['Traé el equipo', 'Lo revisamos y te confirmamos el presupuesto final antes de reparar.'],
            ].map(([t, d], n) => (
              <li className="flex items-start gap-4" key={t}>
                <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-ink font-code text-lg font-bold text-accent">{n + 1}</span>
                <div>
                  <p className="font-display text-2xl font-bold uppercase leading-none">{t}</p>
                  <p className="mt-1 text-zinc-700">{d}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex items-center gap-4 rounded-lg border-2 border-ink bg-accent p-4 text-ink">
            <p className="font-code text-5xl font-bold leading-none">{WARRANTY_DAYS}</p>
            <p className="font-display text-2xl font-bold uppercase leading-tight">
              días de garantía <span className="block font-sans text-sm font-medium normal-case">si vuelve la misma falla, la arreglamos sin cargo.</span>
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <QuoteForm faults={FAULTS} warrantyDays={WARRANTY_DAYS} />
        </div>
      </div>
    </main>
  );
}
