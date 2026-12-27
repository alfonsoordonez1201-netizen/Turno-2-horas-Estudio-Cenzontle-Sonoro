import { createHash } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';

import { db } from '@/db';
import { commands, events, orders, products, repairOrders, returns, staffRoles, users } from '@/db/schema';
import { isAdmin } from '@/lib/admin';

export type Role = 'admin' | 'mostrador' | 'tecnico' | 'reparto' | 'cliente';
export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administración',
  mostrador: 'Mostrador',
  tecnico: 'Técnico',
  reparto: 'Reparto',
  cliente: 'Cliente',
};

export const ZONES = {
  centro: { name: 'Centro', fee: 60 },
  media: { name: 'Zona media', fee: 90 },
  periferica: { name: 'Periférica', fee: 140 },
} as const;
export type ZoneKey = keyof typeof ZONES;
export const FREE_SHIPPING_FROM = 1500;
export const HOME_SERVICE_FEE = 250;
export const WINDOWS = { A: '10:00–14:00', B: '15:00–19:00' } as const;
export type WindowKey = keyof typeof WINDOWS;
export const MAX_DISCOUNT_PCT = 10;
export const PENDING_HOURS = 24;
export const RETURN_DAYS = 7;
export const WARRANTY_DAYS = 30;
export const HOURS_TEXT = 'Lunes a viernes 10:00–19:00 · Sábado 11:30–18:30';

export const ORDER_STATES = ['Pendiente de confirmación', 'Confirmado', 'Preparado', 'En reparto', 'Entregado', 'Retirado', 'Vencido', 'Cancelado'] as const;
export const REPAIR_STATES = ['Recibido', 'En diagnóstico', 'Presupuestado', 'Aprobado', 'En reparación', 'Listo', 'Entregado', 'Sin reparación', 'Sin respuesta'] as const;
export const RETURN_STATES = ['Solicitada', 'En revisión', 'Aceptada', 'Rechazada', 'Cambio realizado'] as const;

export const FAULTS: Record<string, string> = {
  pantalla: 'Pantalla rota o sin imagen',
  bateria: 'Batería: dura poco o se hincha',
  carga: 'No carga / puerto de carga',
  agua: 'Se mojó',
  camara: 'Cámara',
  altavoz: 'Altavoz o micrófono',
  software: 'Se traba / no enciende',
};

export const money = (n: number | null | undefined) =>
  n == null ? '—' : new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const dayOf = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(ms);
export const dateTime = (ms: number | null | undefined) =>
  ms ? new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'short', timeStyle: 'short' }).format(ms) : '—';
export const dayLabel = (d: string | null) =>
  d ? new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00Z')) : '—';
export const windowLabel = (day: string | null, w: string | null) => {
  if (!w) return '—';
  const sat = day ? new Date(day + 'T12:00:00Z').getUTCDay() === 6 : false;
  if (sat) return w === 'A' ? '11:30–14:00' : '15:00–18:30';
  return WINDOWS[w as WindowKey] ?? w;
};
export const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 12)}`;

export class DomainError extends Error {
  constructor(message: string, public code: 'conflict' | 'stale' | 'invalid' | 'forbidden' | 'idempotency' = 'invalid', public data?: Record<string, unknown>) {
    super(message);
  }
}

export type Outcome = { ok: true; message: string; result?: Record<string, unknown>; replay?: boolean } | { ok: false; message: string; code: string; data?: Record<string, unknown> };

/** Rol del usuario: administración por correo verificado, personal por tabla, todo lo demás es cliente. */
export async function roleOf(user: { email: string; emailVerified?: boolean | null; id?: string } | null | undefined): Promise<Role | null> {
  if (!user) return null;
  if (isAdmin(user as never)) return 'admin';
  if (!user.emailVerified) return 'cliente';
  const [row] = await db.select({ role: staffRoles.role }).from(staffRoles).where(eq(staffRoles.email, user.email.toLowerCase())).limit(1);
  return (row?.role as Role) ?? 'cliente';
}

export type Ev = { entity: string; entityId: string; from?: string; to?: string; effect: string; reason?: string };
export type Handled = { stmts: BatchItem<'sqlite'>[]; message: string; result?: Record<string, unknown>; events?: Ev[] };
export type Cmd = {
  id: string;
  type: string;
  entity: 'pedido' | 'reparacion' | 'devolucion' | 'producto' | 'caja' | 'propuesta' | 'compra' | 'rol';
  entityId?: string | null;
  actor: string;
  expectedRevision?: number | null;
  data: unknown;
};

const REV_TABLE = { pedido: orders, reparacion: repairOrders, devolucion: returns, producto: products } as const;

/** Sube la revisión de un registro; si la revisión esperada ya no es la actual, la columna queda NULL y todo el lote se deshace. */
export const nextRev = (expected: number) => sql`CASE WHEN revision = ${expected} THEN revision + 1 ELSE NULL END`;

function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

function friendly(e: unknown): DomainError {
  const msg = String((e as { cause?: { message?: string } })?.cause?.message ?? (e as Error)?.message ?? e);
  if (/_stock_chk|CHECK constraint/i.test(msg)) return new DomainError('Esa unidad la acaban de reservar o vender, mirá la bodega o elegí otra.', 'conflict');
  if (/NOT NULL constraint failed: \w+\.revision/i.test(msg)) return new DomainError('Alguien cambió este registro antes que vos. Recargá la pantalla y volvé a intentar.', 'stale');
  if (/NOT NULL constraint failed: returns\.number/i.test(msg)) return new DomainError('La cantidad supera lo que compraste: ya hay una devolución por esa unidad.', 'conflict');
  if (/NOT NULL constraint failed: repair_orders\.number/i.test(msg)) return new DomainError('Ya hay un reclamo de garantía abierto para esta reparación.', 'conflict');
  if (/NOT NULL constraint failed: proposals\.status/i.test(msg)) return new DomainError('Esa propuesta ya fue resuelta.', 'conflict');
  if (/UNIQUE constraint failed: \w+\.(number|serial)/i.test(msg)) return new DomainError('Se cruzó con otra operación. Volvé a intentar.', 'conflict');
  console.error('command failed', msg);
  return new DomainError('No se pudo completar. No se guardó nada; probá de nuevo.', 'invalid');
}

export async function runCommand(cmd: Cmd, handler: () => Promise<Handled>): Promise<Outcome> {
  const now = Date.now();
  const hash = createHash('sha256').update(stable({ t: cmd.type, e: cmd.entityId ?? null, d: cmd.data })).digest('hex');
  const stored_ = () => db.select().from(commands).where(eq(commands.id, cmd.id)).limit(1);
  const replay = (prev: typeof commands.$inferSelect): Outcome => {
    if (prev.dataHash !== hash || prev.actor !== cmd.actor) {
      console.log('command id reused with other data', cmd.id);
      return { ok: false, code: 'idempotency', message: 'Ese comando ya se usó con otros datos. Recargá la pantalla.' };
    }
    const stored = JSON.parse(prev.result) as { message: string; result?: Record<string, unknown>; code?: string; data?: Record<string, unknown> };
    return prev.status === 'aplicado'
      ? { ok: true, message: stored.message, result: stored.result, replay: true }
      : { ok: false, code: stored.code ?? 'rechazado', message: stored.message, data: stored.data };
  };
  const [prev] = await stored_();
  if (prev) return replay(prev);
  const reject = async (e: DomainError): Promise<Outcome> => {
    await db
      .insert(commands)
      .values({
        id: cmd.id, type: cmd.type, entity: cmd.entity, entityId: cmd.entityId ?? null, actor: cmd.actor, at: now,
        expectedRevision: cmd.expectedRevision ?? null, data: JSON.stringify(cmd.data ?? null), dataHash: hash,
        status: 'rechazado', result: JSON.stringify({ message: e.message, code: e.code, data: e.data }),
      })
      .onConflictDoNothing();
    console.log('command rejected', cmd.type, cmd.id, e.code);
    return { ok: false, code: e.code, message: e.message, data: e.data };
  };
  try {
    if (cmd.expectedRevision != null && cmd.entityId && cmd.entity in REV_TABLE) {
      const t = REV_TABLE[cmd.entity as keyof typeof REV_TABLE];
      const [row] = await db.select({ revision: t.revision }).from(t).where(eq(t.id, cmd.entityId)).limit(1);
      if (!row) throw new DomainError('No encontramos ese registro.', 'invalid');
      if (row.revision !== cmd.expectedRevision) throw new DomainError('Alguien cambió este registro antes que vos. Recargá la pantalla y volvé a intentar.', 'stale');
    }
    const h = await handler();
    const result = { message: h.message, result: h.result };
    const evs = (h.events ?? []).map((e, i) => ({
      id: `${cmd.id}-e${i}`, commandId: cmd.id, entity: e.entity, entityId: e.entityId, fromState: e.from ?? '', toState: e.to ?? '',
      effect: e.effect, reason: e.reason ?? '', at: now,
    }));
    await db.batch([
      ...h.stmts,
      db.insert(commands).values({
        id: cmd.id, type: cmd.type, entity: cmd.entity, entityId: cmd.entityId ?? null, actor: cmd.actor, at: now,
        expectedRevision: cmd.expectedRevision ?? null, data: JSON.stringify(cmd.data ?? null), dataHash: hash,
        status: 'aplicado', result: JSON.stringify(result),
      }),
      ...(evs.length ? [db.insert(events).values(evs)] : []),
    ] as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
    console.log('command applied', cmd.type, cmd.id);
    return { ok: true, message: h.message, result: h.result };
  } catch (e) {
    // Si el mismo comando llegó dos veces a la vez, el que perdió devuelve el resultado del que ya se guardó.
    const [won] = await stored_();
    if (won) return replay(won);
    return reject(e instanceof DomainError ? e : friendly(e));
  }
}

export async function userName(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const rows = await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, ids));
  return Object.fromEntries(rows.map((r) => [r.id, r.name || r.email]));
}
