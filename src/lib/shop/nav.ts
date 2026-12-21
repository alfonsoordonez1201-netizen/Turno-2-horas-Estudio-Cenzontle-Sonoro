import type { Role } from './core';

type L = { href: string; label: string };
const ALL: Record<string, L> = {
  portal: { href: '/portal', label: 'Mis pedidos' },
  mostrador: { href: '/mostrador', label: 'Mostrador' },
  tecnico: { href: '/tecnico', label: 'Técnico' },
  reparto: { href: '/reparto', label: 'Reparto' },
  admin: { href: '/admin', label: 'Administración' },
};

/** Enlaces de la sesión iniciada, según el rol. */
export function navForRole(role: Role | null | undefined): L[] {
  switch (role) {
    case 'admin': return [ALL.mostrador, ALL.tecnico, ALL.reparto, ALL.admin, ALL.portal];
    case 'mostrador': return [ALL.mostrador, ALL.portal];
    case 'tecnico': return [ALL.tecnico, ALL.portal];
    case 'reparto': return [ALL.reparto, ALL.portal];
    default: return [ALL.portal];
  }
}
