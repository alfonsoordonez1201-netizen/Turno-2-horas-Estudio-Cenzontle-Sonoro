import { redirect } from 'next/navigation';

import { currentSession } from '@/lib/auth';
import { roleOf, type Role } from './core';

/** Sesión y rol de una pantalla interna: sin sesión va a /login; con otro rol devuelve `denied`. */
export async function guard(allowed: Role[]) {
  const session = await currentSession();
  if (!session) redirect('/login');
  const role = (await roleOf(session.user)) ?? 'cliente';
  return { user: session.user, role, denied: !allowed.includes(role) };
}
