import Link from 'next/link';

import { hasShell, site } from '@/lib/site';
import { HOURS_TEXT } from '@/lib/shop/core';

const a = 'rounded-sm underline-offset-4 outline-none transition-colors hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-accent';

// El pie de todas las rutas (lo dibuja layout.tsx).
export function SiteFooter() {
  if (!hasShell()) return null;
  return (
    <footer className="mt-auto bg-ink text-sm text-zinc-300">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="flex items-center gap-2.5 font-display text-2xl font-bold uppercase tracking-wide text-white">
            {site.logo ? <img alt="" className="size-8 rounded-md" src={site.logo} /> : null}
            {site.name}
          </p>
          <p className="mt-3 max-w-xs leading-6">
            Taller de celulares. Accesorios y reparaciones en el mostrador, por WhatsApp y en la tienda web.
          </p>
        </div>
        <div>
          <p className="font-code text-xs font-bold uppercase tracking-wide text-accent">Horario del taller</p>
          <p className="mt-3 leading-6">{HOURS_TEXT}</p>
          <p className="mt-2 leading-6 text-zinc-400">Entregas a domicilio en dos ventanas: 10:00–14:00 y 15:00–19:00.</p>
        </div>
        <div>
          <p className="font-code text-xs font-bold uppercase tracking-wide text-accent">Atajos</p>
          <ul className="mt-3 grid gap-2">
            <li>
              <Link className={a} href="/">
                Tienda de accesorios
              </Link>
            </li>
            <li>
              <Link className={a} href="/cotizador">
                Cotizar una reparación
              </Link>
            </li>
            <li>
              <Link className={a} href="/portal">
                Mis pedidos
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 font-code text-xs text-zinc-400 sm:px-6">
          <p>
            © {new Date().getFullYear()} {site.name}
          </p>
          <p>Datos de ejemplo: productos, precios y pedidos son de muestra.</p>
        </div>
      </div>
    </footer>
  );
}
