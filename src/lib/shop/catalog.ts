import { asc } from 'drizzle-orm';

import { db } from '@/db';
import { products } from '@/db/schema';
import { sweepExpired, slotsOpen } from './orders';
import { dayLabel } from './core';

export type CatalogItem = {
  id: string;
  sku: string;
  name: string;
  category: string;
  compat: string;
  price: number;
  /** disponible | pocas (quedan pocas) | agotado: la web nunca muestra costo, stock exacto ni lo reservado como libre */
  status: 'disponible' | 'pocas' | 'agotado';
  /** Máximo que se puede pedir por pedido (tope de 6, nunca el stock exacto). */
  maxQty: number;
};

/** Vista pública del catálogo: solo columnas seguras; disponible = físico − reservas. */
export async function getCatalog(): Promise<{ items: CatalogItem[]; slots: { day: string; label: string; A: boolean; B: boolean }[] }> {
  await sweepExpired();
  const rows = await db
    .select({ id: products.id, sku: products.sku, name: products.name, category: products.category, compat: products.compat, price: products.price, v: products.stockVitrina, b: products.stockBodega, r: products.reserved })
    .from(products)
    .orderBy(asc(products.category), asc(products.name))
    .limit(200);
  const items = rows.map((p) => {
    const avail = p.v + p.b - p.r;
    return { id: p.id, sku: p.sku, name: p.name, category: p.category, compat: p.compat, price: p.price, status: avail <= 0 ? 'agotado' : avail <= 2 ? 'pocas' : 'disponible', maxQty: Math.min(avail, 6) } as CatalogItem;
  });
  const slots = (await slotsOpen()).map((s) => ({ ...s, label: dayLabel(s.day) }));
  return { items, slots };
}
