'use server';

import { revalidatePath } from 'next/cache';
import { totalum } from 'totalum-sdk';

import { currentSession } from '@/lib/auth';
import { roleOf, type Outcome, type Role } from '@/lib/shop/core';
import { authorizeDiscount, createOrder, proposeTransfer, resolveProposal, transitionOrder, type OrderAction } from '@/lib/shop/orders';
import { adjustClosing, closeCash, receivePurchase, setStaffRole } from '@/lib/shop/ops';
import { createRepair, repairAction, requestWarranty, type RepairAction } from '@/lib/shop/repairs';
import { requestReturn, reviewReturn, type ReturnAction } from '@/lib/shop/returns';

type State = Outcome | null;
const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const n = (fd: FormData, k: string) => Number(String(fd.get(k) ?? '').replace(',', '.')) || 0;
const cid = (fd: FormData) => s(fd, 'commandId') || crypto.randomUUID();
const rev = (fd: FormData) => Number(s(fd, 'rev')) || 0;
const fail = (message: string, code = 'forbidden'): Outcome => ({ ok: false, code, message });

type Who = { error: Outcome; user?: undefined; role?: undefined } | { error?: undefined; user: NonNullable<Awaited<ReturnType<typeof currentSession>>>['user']; role: Role };
async function who(roles?: Role[]): Promise<Who> {
  const session = await currentSession();
  if (!session) return { error: fail('Iniciá sesión para continuar.') };
  const role = (await roleOf(session.user)) ?? 'cliente';
  if (roles && !roles.includes(role)) return { error: fail('Esta pantalla no corresponde a tu rol.') };
  return { user: session.user, role };
}
/** Un correo sin confirmar no da acceso a nada: cualquiera podría registrarse con el de otra persona. */
const mail = (u: { email: string; emailVerified?: boolean | null }) => (u.emailVerified ? u.email : '');
const done = (o: Outcome, ...paths: string[]) => {
  if (o.ok) for (const p of ['/', ...paths]) revalidatePath(p);
  return o;
};
function items(fd: FormData): { productId: string; qty: number }[] {
  try {
    const raw = JSON.parse(s(fd, 'items'));
    return Array.isArray(raw) ? raw.map((r) => ({ productId: String(r.productId), qty: Number(r.qty) })) : [];
  } catch {
    return [];
  }
}

/** Tienda web: pedido con entrega a domicilio. Campos: items (JSON [{productId, qty}]), name, email, phone, address, zone, day, window. */
export async function placeWebOrder(_p: State, fd: FormData): Promise<Outcome> {
  const session = await currentSession();
  return done(
    await createOrder({
      commandId: cid(fd), channel: 'web', items: items(fd), name: s(fd, 'name'), email: s(fd, 'email') || session?.user.email || '', phone: s(fd, 'phone'),
      address: s(fd, 'address'), zone: s(fd, 'zone'), day: s(fd, 'day'), window: s(fd, 'window'), userId: session?.user.id ?? null, actorId: session?.user.id ?? 'web',
    }),
    '/portal', '/mostrador',
  );
}

/** Cotizador: campos name, email, phone, model, fault, description, photos (archivos). */
export async function submitQuote(_p: State, fd: FormData): Promise<Outcome> {
  const session = await currentSession();
  const urls: string[] = [];
  for (const f of fd.getAll('photos')) {
    if (!(f instanceof File) || !f.size) continue;
    if (!f.type.startsWith('image/') || f.size > 6_000_000) return fail('Las fotos tienen que ser imágenes de hasta 6 MB.', 'invalid');
    if (urls.length >= 3) break;
    try {
      urls.push((await totalum.files.upload(f, { name: f.name })).fileUrl ?? '');
    } catch (e) {
      console.error('photo upload failed', e);
      return fail('No pudimos subir una foto. Probá con otra o enviá sin fotos.', 'invalid');
    }
  }
  return done(
    await createRepair({
      commandId: cid(fd), name: s(fd, 'name'), email: s(fd, 'email') || session?.user.email || '', phone: s(fd, 'phone'), model: s(fd, 'model'),
      fault: s(fd, 'fault'), description: s(fd, 'description'), photos: urls, userId: session?.user.id ?? null, actorId: session?.user.id ?? 'web',
    }),
    '/portal', '/tecnico',
  );
}

/** Mostrador: venta rápida. Campos: items, channel (mostrador|whatsapp), name, phone, discountPct, method, zone/day/window (WhatsApp con entrega). */
export async function posSale(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['mostrador', 'admin']);
  if (w.error) return w.error;
  const channel = s(fd, 'channel') === 'whatsapp' ? 'whatsapp' : 'mostrador';
  return done(
    await createOrder({
      commandId: cid(fd), channel, items: items(fd), name: s(fd, 'name') || 'Cliente de mostrador', email: s(fd, 'email'), phone: s(fd, 'phone'), address: s(fd, 'address'),
      zone: s(fd, 'zone') || null, day: s(fd, 'day') || null, window: s(fd, 'window') || null, discountPct: n(fd, 'discountPct'), method: s(fd, 'method') || 'efectivo',
      actorId: w.user.id,
    }),
    '/mostrador', '/admin', '/reparto',
  );
}

export async function orderAction(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['mostrador', 'reparto', 'admin']);
  if (w.error) return w.error;
  return done(
    await transitionOrder({ commandId: cid(fd), orderId: s(fd, 'orderId'), action: s(fd, 'action') as OrderAction, expectedRevision: rev(fd), actorId: w.user.id, role: w.role, method: s(fd, 'method') }),
    '/mostrador', '/reparto', '/admin', '/portal',
  );
}

export async function discountDecision(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['admin']);
  if (w.error) return w.error;
  return done(await authorizeDiscount({ commandId: cid(fd), orderId: s(fd, 'orderId'), expectedRevision: rev(fd), actorId: w.user.id, approve: s(fd, 'approve') === '1' }), '/mostrador', '/admin');
}

export async function transferProposal(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['mostrador', 'admin']);
  if (w.error) return w.error;
  return done(await proposeTransfer({ commandId: cid(fd), productId: s(fd, 'productId'), qty: Math.floor(n(fd, 'qty')), actorId: w.user.id }), '/mostrador', '/admin');
}

export async function proposalDecision(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['mostrador', 'admin']);
  if (w.error) return w.error;
  return done(await resolveProposal({ commandId: cid(fd), proposalId: s(fd, 'proposalId'), apply: s(fd, 'apply') === '1', note: s(fd, 'note'), actorId: w.user.id }), '/mostrador', '/admin');
}

export async function repairStep(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who();
  if (w.error) return w.error;
  return done(
    await repairAction({
      commandId: cid(fd), repairId: s(fd, 'repairId'), action: s(fd, 'action') as RepairAction, expectedRevision: rev(fd), actorId: w.user.id, role: w.role, userId: w.user.id, email: mail(w.user),
      diagnosis: s(fd, 'diagnosis'), partIds: fd.getAll('partIds').map(String), laborIds: fd.getAll('laborIds').map(String), itemId: s(fd, 'itemId'), method: s(fd, 'method'),
    }),
    '/tecnico', '/portal', '/mostrador', '/admin',
  );
}

export async function warrantyRequest(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who();
  if (w.error) return w.error;
  return done(await requestWarranty({ commandId: cid(fd), originalId: s(fd, 'repairId'), userId: w.user.id, email: mail(w.user) }), '/portal', '/tecnico');
}

export async function returnRequest(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who();
  if (w.error) return w.error;
  return done(
    await requestReturn({ commandId: cid(fd), orderId: s(fd, 'orderId'), itemId: s(fd, 'itemId'), qty: Math.floor(n(fd, 'qty')) || 1, reason: s(fd, 'reason'), unused: s(fd, 'unused') === 'on', packaging: s(fd, 'packaging') === 'on', userId: w.user.id, email: mail(w.user) }),
    '/portal', '/mostrador', '/admin',
  );
}

export async function returnStep(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['mostrador', 'admin']);
  if (w.error) return w.error;
  return done(
    await reviewReturn({ commandId: cid(fd), returnId: s(fd, 'returnId'), action: s(fd, 'action') as ReturnAction, expectedRevision: rev(fd), actorId: w.user.id, role: w.role, disposition: s(fd, 'disposition'), note: s(fd, 'note'), method: s(fd, 'method') }),
    '/mostrador', '/portal', '/admin',
  );
}

export async function purchaseReceive(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['admin']);
  if (w.error) return w.error;
  const ref = s(fd, 'ref'); // "producto:ID" o "refaccion:ID"
  const [kind, refId] = [ref.split(':')[0] as 'producto' | 'refaccion', ref.split(':').slice(1).join(':')];
  return done(await receivePurchase({ commandId: cid(fd), kind, refId, qty: Math.floor(n(fd, 'qty')), unitCost: n(fd, 'unitCost'), actorId: w.user.id }), '/admin', '/mostrador');
}

export async function cashClose(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['mostrador', 'admin']);
  if (w.error) return w.error;
  return done(await closeCash({ commandId: cid(fd), counted: n(fd, 'counted'), reason: s(fd, 'reason'), actorId: w.user.id }), '/admin', '/mostrador');
}

export async function closingAdjust(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['admin']);
  if (w.error) return w.error;
  return done(await adjustClosing({ commandId: cid(fd), closingId: s(fd, 'closingId'), amount: n(fd, 'amount'), note: s(fd, 'note'), actorId: w.user.id }), '/admin');
}

export async function assignRole(_p: State, fd: FormData): Promise<Outcome> {
  const w = await who(['admin']);
  if (w.error) return w.error;
  return done(await setStaffRole({ commandId: cid(fd), email: s(fd, 'email'), role: s(fd, 'role'), actorId: w.user.id }), '/admin');
}
