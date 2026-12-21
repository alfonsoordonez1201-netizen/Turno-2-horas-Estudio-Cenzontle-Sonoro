import Link from 'next/link';

import { SalirButton } from '@/components/salir-button';
import { currentSession } from '@/lib/auth';
import { hasShell, site } from '@/lib/site';
import { roleOf } from '@/lib/shop/core';
import { navForRole } from '@/lib/shop/nav';

const link =
  'rounded-md px-2.5 py-2 font-code text-[13px] font-medium uppercase tracking-wide text-zinc-300 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-accent';

// El encabezado de todas las rutas (lo dibuja layout.tsx): oscuro, como la barra de un punto de venta.
export async function SiteHeader() {
  if (!hasShell()) return null;
  const session = site.accounts ? await currentSession({ admin: false }) : null;
  const staff = session ? navForRole(await roleOf(session.user)) : [];
  const links = session ? [...site.nav, ...staff, { href: '/account', label: 'Cuenta' }] : site.nav;
  const many = links.length > 6; // el personal ve más enlaces: el menú completo aparece en pantallas más anchas
  const items = (
    <>
      {links.map((l) => (
        <Link className={link} href={l.href} key={l.href}>
          {l.label}
        </Link>
      ))}
      {!site.accounts ? null : session ? (
        <SalirButton className={`${link} text-left`} />
      ) : (
        <>
          <Link className={link} href="/login">
            Entrar
          </Link>
          <Link
            className="rounded-md bg-accent px-4 py-2 text-center font-code text-[13px] font-bold uppercase tracking-wide text-ink outline-none transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-white"
            href="/register"
          >
            Crear cuenta
          </Link>
        </>
      )}
    </>
  );
  return (
    <header className="sticky top-0 z-30 border-b-2 border-brand bg-ink text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          className="flex min-w-0 items-center gap-2.5 rounded-md font-display text-2xl font-bold uppercase tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-accent"
          href="/"
        >
          {site.logo ? <img alt="" className="size-9 shrink-0 rounded-md" src={site.logo} /> : null}
          <span className="truncate">{site.name}</span>
        </Link>
        <nav className={`hidden items-center gap-0.5 ${many ? 'xl:flex' : 'md:flex'}`}>{items}</nav>
        <details className={`relative ${many ? 'xl:hidden' : 'md:hidden'}`}>
          <summary
            aria-label="Menú"
            className="cursor-pointer list-none rounded-md p-2 text-white outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden"
          >
            <svg aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="square" />
            </svg>
          </summary>
          <nav className="absolute right-0 mt-3 grid w-64 gap-1 rounded-lg border border-white/15 bg-ink p-2 shadow-xl">
            {items}
          </nav>
        </details>
      </div>
    </header>
  );
}
