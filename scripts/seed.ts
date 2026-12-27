import { hashPassword } from 'better-auth/crypto';

import { db } from '@/db';
import {
  accounts, cashClosings, commands, events, labor, orderItems, orders, parts, payments, products, proposals, repairItems, repairOrders, returns, staffRoles, suppliers, users,
} from '@/db/schema';
import { ZONES, FREE_SHIPPING_FROM, dayOf, r2 } from '@/lib/shop/core';
import { estimate } from '@/lib/shop/repairs';

if (process.env.TOTALUM_ENV !== 'dev') throw new Error('seed: solo en la base de desarrollo');

const now = Date.now();
const H = 3_600_000;
const ago = (h: number) => now - h * H;
const day = (offset: number) => {
  let t = now + offset * 24 * H;
  while (new Date(dayOf(t) + 'T12:00:00Z').getUTCDay() === 0) t += 24 * H;
  return dayOf(t);
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ins(table: any, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const size = Math.max(1, Math.floor(90 / Object.keys(rows[0]).length));
  for (let i = 0; i < rows.length; i += size) await db.insert(table).values(rows.slice(i, i + size)).onConflictDoNothing();
}

// ---------- Personas de prueba (una por rol) ----------
const PASS = 'Taller2026!';
const team = [
  { id: 'usr-admin', name: 'Valeria Núñez (administración)', email: 'admin@taller-demo.mx', role: 'admin' },
  { id: 'usr-mostrador', name: 'Diego Ibarra (mostrador)', email: 'mostrador@taller-demo.mx', role: 'mostrador' },
  { id: 'usr-tecnico', name: 'Rodrigo Salas (técnico)', email: 'tecnico@taller-demo.mx', role: 'tecnico' },
  { id: 'usr-reparto', name: 'Camila Ortega (reparto)', email: 'reparto@taller-demo.mx', role: 'reparto' },
  { id: 'usr-cliente', name: 'Lucía Fernández (cliente)', email: 'cliente@taller-demo.mx', role: 'cliente' },
];
const hash = await hashPassword(PASS);
await ins(users, team.map((u) => ({ id: u.id, name: u.name, email: u.email, emailVerified: true, createdAt: new Date(ago(900)), updatedAt: new Date(ago(900)) })));
await ins(accounts, team.map((u) => ({ id: `acc-${u.id}`, userId: u.id, accountId: u.id, providerId: 'credential', password: hash, createdAt: new Date(ago(900)), updatedAt: new Date(ago(900)) })));
await ins(staffRoles, team.filter((u) => u.role !== 'cliente').map((u) => ({ email: u.email, role: u.role, createdAt: ago(900) })));

await ins(suppliers, [
  { id: 'sup-a', name: 'Proveedor A · Accesorios', kind: 'accesorios', leadDays: 3 },
  { id: 'sup-b', name: 'Proveedor B · Refacciones', kind: 'refacciones', leadDays: 2 },
]);

// ---------- Productos (60) ----------
// sku, nombre, categoría, compatibilidad, precio, costo, mínimo, [vitrina, bodega] opcional
type P = [string, string, string, string, number, number, number, [number, number]?];
const prodRows: P[] = [
  ['CAR-20W', 'Cargador 20 W USB-C', 'Cargadores', 'iPhone 8 a 14, Galaxy, Redmi, Moto', 249, 118, 3, [1, 0]],
  ['CAR-30W', 'Cargador 30 W USB-C GaN', 'Cargadores', 'Todos los celulares USB-C', 399, 205, 3],
  ['CAR-AUTO', 'Cargador de auto 2 puertos 36 W', 'Cargadores', 'Universal USB-A y USB-C', 179, 82, 3],
  ['CAR-INAL', 'Cargador inalámbrico 15 W', 'Cargadores', 'iPhone 12 a 14, Galaxy S23', 329, 160, 3],
  ['CAR-25W', 'Cargador 25 W Super Fast', 'Cargadores', 'Galaxy A54, Galaxy S23', 299, 148, 3],
  ['CAR-12W', 'Cargador 12 W USB-A', 'Cargadores', 'Universal USB-A', 129, 58, 3],
  ['CAR-65W', 'Cargador múltiple 65 W 3 puertos', 'Cargadores', 'Celulares, tablets y laptops USB-C', 649, 340, 2],
  ['CAR-MAGS', 'Base MagSafe 15 W', 'Cargadores', 'iPhone 12 a 14', 449, 230, 2],
  ['CAB-LIGHT', 'Cable USB-C a Lightning 1 m', 'Cables', 'iPhone 8 a 14', 189, 84, 4],
  ['CAB-C2C-1M', 'Cable USB-C a USB-C 1 m', 'Cables', 'Galaxy, Redmi, Moto, iPhone 15', 149, 62, 4],
  ['CAB-C2C-2M', 'Cable USB-C a USB-C 2 m', 'Cables', 'Galaxy, Redmi, Moto, iPhone 15', 199, 88, 3],
  ['CAB-MICRO', 'Cable Micro USB 1 m', 'Cables', 'Equipos con Micro USB', 79, 31, 4],
  ['CAB-A2C', 'Cable USB-A a USB-C 1 m', 'Cables', 'Galaxy, Redmi, Moto', 99, 40, 4],
  ['CAB-LTRE', 'Cable Lightning trenzado 2 m', 'Cables', 'iPhone 8 a 14', 229, 105, 3],
  ['CAB-OTG', 'Adaptador OTG USB-C', 'Cables', 'Celulares USB-C', 89, 35, 3],
  ['CAB-3EN1', 'Cable 3 en 1 (Lightning, USB-C, Micro)', 'Cables', 'Universal', 159, 70, 4, [1, 0]],
  ['FUN-I11', 'Funda de silicón iPhone 11', 'Fundas', 'iPhone 11', 159, 52, 3],
  ['FUN-I12', 'Funda de silicón iPhone 12', 'Fundas', 'iPhone 12', 169, 55, 3],
  ['FUN-I13', 'Funda de silicón iPhone 13', 'Fundas', 'iPhone 13', 179, 58, 3],
  ['FUN-I14', 'Funda transparente iPhone 14', 'Fundas', 'iPhone 14', 189, 62, 3],
  ['FUN-A14', 'Funda reforzada Galaxy A14', 'Fundas', 'Galaxy A14', 149, 46, 3],
  ['FUN-A54', 'Funda reforzada Galaxy A54', 'Fundas', 'Galaxy A54', 169, 52, 3],
  ['FUN-S23', 'Funda transparente Galaxy S23', 'Fundas', 'Galaxy S23', 199, 66, 3],
  ['FUN-RN12', 'Funda de silicón Redmi Note 12', 'Fundas', 'Redmi Note 12', 139, 42, 3],
  ['FUN-G54', 'Funda reforzada Moto G54', 'Fundas', 'Moto G54', 149, 45, 3],
  ['FUN-G84', 'Funda transparente Moto G84', 'Fundas', 'Moto G84', 139, 42, 3],
  ['FUN-UNI', 'Funda cartera universal 6.5"', 'Fundas', 'Celulares de 6.1" a 6.7"', 219, 90, 3],
  ['FUN-ANTI', 'Funda antigolpes con anillo', 'Fundas', 'Galaxy A54, Redmi Note 12', 189, 71, 3],
  ['VID-I11', 'Vidrio templado iPhone 11', 'Protectores', 'iPhone 11', 99, 22, 5],
  ['VID-I12', 'Vidrio templado iPhone 12', 'Protectores', 'iPhone 12', 109, 24, 5],
  ['VID-I13', 'Vidrio templado iPhone 13', 'Protectores', 'iPhone 13', 119, 26, 5],
  ['VID-I14', 'Vidrio templado iPhone 14', 'Protectores', 'iPhone 14', 119, 26, 5],
  ['VID-A14', 'Vidrio templado Galaxy A14', 'Protectores', 'Galaxy A14', 89, 19, 5],
  ['VID-A54', 'Vidrio templado Galaxy A54', 'Protectores', 'Galaxy A54', 99, 21, 5],
  ['VID-S23', 'Vidrio curvo UV Galaxy S23', 'Protectores', 'Galaxy S23', 249, 95, 3],
  ['VID-RN12', 'Vidrio templado Redmi Note 12', 'Protectores', 'Redmi Note 12', 89, 19, 5],
  ['VID-G54', 'Vidrio templado Moto G54', 'Protectores', 'Moto G54', 89, 19, 5],
  ['VID-G84', 'Vidrio templado Moto G84', 'Protectores', 'Moto G84', 89, 19, 5],
  ['AUD-USBC', 'Audífonos con cable USB-C', 'Audio', 'Celulares USB-C', 169, 68, 3],
  ['AUD-JACK', 'Audífonos con cable 3.5 mm', 'Audio', 'Universal 3.5 mm', 79, 28, 4, [1, 0]],
  ['AUD-TWS', 'Audífonos Bluetooth TWS con estuche', 'Audio', 'Universal Bluetooth 5.3', 449, 215, 3],
  ['AUD-DIAD', 'Audífonos de diadema Bluetooth', 'Audio', 'Universal Bluetooth', 599, 290, 2],
  ['AUD-BOCI', 'Bocina Bluetooth mini resistente al agua', 'Audio', 'Universal Bluetooth', 379, 175, 2],
  ['AUD-ADAP', 'Adaptador USB-C a 3.5 mm', 'Audio', 'Celulares USB-C', 99, 38, 3],
  ['BAT-5K', 'Batería externa 5,000 mAh mini', 'Baterías externas', 'Universal USB-C', 269, 124, 4, [0, 0]],
  ['BAT-10K', 'Batería externa 10,000 mAh', 'Baterías externas', 'Universal USB-C y USB-A', 379, 175, 3],
  ['BAT-20K', 'Batería externa 20,000 mAh 22.5 W', 'Baterías externas', 'Universal USB-C y USB-A', 649, 320, 2],
  ['BAT-MAGS', 'Batería MagSafe 5,000 mAh', 'Baterías externas', 'iPhone 12 a 14', 599, 295, 2],
  ['SOP-AUTO', 'Soporte de auto con ventosa', 'Soportes', 'Celulares de 4" a 7"', 189, 78, 3],
  ['SOP-TRIP', 'Tripié flexible con control remoto', 'Soportes', 'Universal', 229, 98, 3, [1, 0]],
  ['SOP-ANI', 'Anillo sujetador adhesivo', 'Soportes', 'Universal', 49, 14, 5],
  ['SOP-ESC', 'Soporte de escritorio plegable', 'Soportes', 'Celulares y tablets', 129, 52, 3],
  ['SD-64', 'Memoria microSD 64 GB clase 10', 'Memorias', 'Celulares con ranura microSD', 129, 62, 3],
  ['SD-128', 'Memoria microSD 128 GB clase 10', 'Memorias', 'Celulares con ranura microSD', 199, 98, 3],
  ['SD-256', 'Memoria microSD 256 GB A2', 'Memorias', 'Celulares con ranura microSD', 389, 205, 2, [0, 1]],
  ['USB-64', 'Memoria USB-C 64 GB', 'Memorias', 'Celulares USB-C y computadoras', 169, 78, 3],
  ['HER-KIT', 'Kit de 25 destornilladores de precisión', 'Herramientas', 'Reparación de celulares', 249, 105, 2],
  ['HER-VENT', 'Ventosa y espátulas de apertura', 'Herramientas', 'Reparación de celulares', 99, 38, 3],
  ['HER-LIMP', 'Limpiador de pantallas con microfibra', 'Herramientas', 'Universal', 69, 24, 4],
  ['HER-ESP', 'Espuma y cinta adhesiva para sellado', 'Herramientas', 'Reparación de celulares', 79, 28, 3, [1, 0]],
];
const salesNeeded = 3; // los productos de pedidos de ejemplo necesitan stock suficiente
const prodStock = (p: P, i: number): [number, number] => p[7] ?? [1 + (i % 4), 2 + ((i * 3) % 6)];
const prodById = new Map(prodRows.map((p, i) => [p[0], { p, i }]));
const pid = (sku: string) => `prd-${sku.toLowerCase()}`;
void salesNeeded;

// ---------- Pedidos de ejemplo ----------
type O = { n: number; ch: 'web' | 'whatsapp' | 'mostrador'; st: string; items: [string, number][]; at: number; user?: string; name: string; zone?: keyof typeof ZONES; dayOff?: number; w?: 'A' | 'B'; drv?: boolean; pay?: string; del?: number; disc?: number; discSt?: string; exp?: number | null; rev?: number; phone?: string };
const phone = (k: number) => `55 5${String(100 + k).padStart(3, '0')} ${String(2000 + k * 37).slice(0, 4)}`;
const O_: O[] = [
  { n: 1001, ch: 'web', st: 'Entregado', items: [['FUN-I13', 1], ['VID-I13', 1]], at: ago(144), user: 'usr-cliente', name: 'Lucía Fernández', zone: 'centro', dayOff: -5, w: 'A', drv: true, pay: 'efectivo', del: ago(120), rev: 4 },
  { n: 1002, ch: 'web', st: 'Pendiente de confirmación', items: [['CAB-C2C-1M', 1], ['CAR-30W', 1]], at: ago(3), user: 'usr-cliente', name: 'Lucía Fernández', zone: 'media', dayOff: 1, w: 'A', exp: ago(-21) },
  { n: 1003, ch: 'web', st: 'Confirmado', items: [['BAT-10K', 1]], at: ago(20), name: 'Tomás Aguilar', zone: 'centro', dayOff: 1, w: 'A' },
  { n: 1004, ch: 'whatsapp', st: 'Preparado', items: [['AUD-TWS', 1], ['FUN-A54', 1]], at: ago(30), name: 'Renata Quiroz', zone: 'periferica', dayOff: 1, w: 'B', drv: true },
  { n: 1005, ch: 'web', st: 'En reparto', items: [['VID-S23', 1], ['FUN-S23', 1]], at: ago(26), name: 'Hugo Valdez', zone: 'centro', dayOff: 0, w: 'A', drv: true },
  { n: 1006, ch: 'whatsapp', st: 'Confirmado', items: [['CAR-INAL', 1]], at: ago(5), name: 'Paula Ledesma' },
  { n: 1007, ch: 'mostrador', st: 'Pendiente de confirmación', items: [['AUD-DIAD', 1]], at: ago(1), name: 'Cliente de mostrador', disc: 15, discSt: 'pendiente' },
  { n: 1008, ch: 'mostrador', st: 'Retirado', items: [['CAB-LIGHT', 2], ['CAR-12W', 1]], at: ago(2), name: 'Cliente de mostrador', pay: 'efectivo', del: ago(2) },
  { n: 1009, ch: 'mostrador', st: 'Retirado', items: [['FUN-I12', 1], ['VID-I12', 1]], at: ago(50), name: 'Mariana Solís', pay: 'tarjeta', del: ago(50) },
  { n: 1010, ch: 'whatsapp', st: 'Retirado', items: [['SD-128', 1]], at: ago(74), name: 'Esteban Rivas', pay: 'transferencia', del: ago(74) },
  { n: 1011, ch: 'web', st: 'Entregado', items: [['CAR-30W', 1], ['CAB-C2C-2M', 1]], at: ago(300), name: 'Irene Montes', zone: 'media', dayOff: -12, w: 'B', drv: true, pay: 'efectivo', del: ago(288) },
  { n: 1012, ch: 'web', st: 'Vencido', items: [['FUN-G54', 1]], at: ago(60), name: 'Sergio Paz', zone: 'centro', dayOff: -2, w: 'A', exp: ago(36) },
  { n: 1013, ch: 'mostrador', st: 'Cancelado', items: [['SOP-ESC', 1]], at: ago(96), name: 'Cliente de mostrador' },
  { n: 1014, ch: 'mostrador', st: 'Retirado', items: [['HER-KIT', 1], ['HER-LIMP', 1]], at: ago(216), name: 'Cliente de mostrador', pay: 'efectivo', del: ago(216) },
  { n: 1015, ch: 'web', st: 'Entregado', items: [['BAT-20K', 1]], at: ago(500), name: 'Fabián Cruz', zone: 'periferica', dayOff: -20, w: 'A', drv: true, pay: 'tarjeta', del: ago(480) },
  { n: 1016, ch: 'mostrador', st: 'Retirado', items: [['SOP-AUTO', 1], ['CAR-AUTO', 1]], at: ago(30), name: 'Cliente de mostrador', pay: 'efectivo', del: ago(30) },
  { n: 1017, ch: 'web', st: 'Entregado', items: [['AUD-USBC', 1], ['CAB-A2C', 1]], at: ago(230), name: 'Adriana Beltrán', zone: 'centro', dayOff: -9, w: 'B', drv: true, pay: 'efectivo', del: ago(216) },
];
const open = new Set(['Pendiente de confirmación', 'Confirmado', 'Preparado', 'En reparto']);
const reserved = new Map<string, number>();
for (const o of O_) if (open.has(o.st)) for (const [s, q] of o.items) reserved.set(s, (reserved.get(s) ?? 0) + q);

// ---------- Refacciones (25) ----------
type R = [string, string, string, number, number, number];
const partRows: R[] = [
  ['REF-PA-I11', 'Pantalla iPhone 11', 'iPhone 11', 1450, 820, 3], ['REF-PA-I12', 'Pantalla iPhone 12', 'iPhone 12', 2350, 1380, 3], ['REF-PA-I13', 'Pantalla iPhone 13', 'iPhone 13', 2950, 1750, 2],
  ['REF-PA-I14', 'Pantalla iPhone 14', 'iPhone 14', 3600, 2150, 2], ['REF-PA-A14', 'Pantalla Galaxy A14', 'Galaxy A14', 1250, 700, 4], ['REF-PA-A54', 'Pantalla Galaxy A54', 'Galaxy A54', 2100, 1250, 3],
  ['REF-PA-RN12', 'Pantalla Redmi Note 12', 'Redmi Note 12', 1350, 760, 3], ['REF-PA-G54', 'Pantalla Moto G54', 'Moto G54', 1300, 740, 3],
  ['REF-BA-I11', 'Batería iPhone 11', 'iPhone 11', 550, 270, 5], ['REF-BA-I12', 'Batería iPhone 12', 'iPhone 12', 650, 330, 4], ['REF-BA-I13', 'Batería iPhone 13', 'iPhone 13', 720, 380, 3],
  ['REF-BA-A54', 'Batería Galaxy A54', 'Galaxy A54', 520, 260, 4], ['REF-BA-A14', 'Batería Galaxy A14', 'Galaxy A14', 450, 220, 4], ['REF-BA-RN12', 'Batería Redmi Note 12', 'Redmi Note 12', 480, 240, 4],
  ['REF-BA-G54', 'Batería Moto G54', 'Moto G54', 490, 250, 3], ['REF-PC-I11', 'Puerto de carga iPhone 11', 'iPhone 11', 390, 170, 4], ['REF-PC-I12', 'Puerto de carga iPhone 12', 'iPhone 12', 420, 190, 3],
  ['REF-PC-A14', 'Puerto de carga Galaxy A14', 'Galaxy A14', 260, 110, 5], ['REF-PC-A54', 'Puerto de carga Galaxy A54', 'Galaxy A54', 290, 130, 4], ['REF-PC-G54', 'Puerto de carga Moto G54', 'Moto G54', 270, 120, 3],
  ['REF-CA-I12', 'Cámara trasera iPhone 12', 'iPhone 12', 980, 540, 2], ['REF-CA-I13', 'Cámara trasera iPhone 13', 'iPhone 13', 1150, 650, 2], ['REF-CA-A54', 'Cámara trasera Galaxy A54', 'Galaxy A54', 850, 470, 2],
  ['REF-AL-I11', 'Altavoz iPhone 11', 'iPhone 11', 210, 90, 4], ['REF-MI-A14', 'Micrófono Galaxy A14', 'Galaxy A14', 180, 80, 4],
];
const partId = (code: string) => `ref-${code.toLowerCase()}`;
const partByCode = new Map(partRows.map((r) => [r[0], r]));

// ---------- Reparaciones de ejemplo ----------
type RP = { n: number; st: string; model: string; fault: string; name: string; user?: string; at: number; desc: string; parts?: string[]; labor?: string[]; consumed?: boolean; dx?: string; del?: number; ready?: number; orig?: number; war?: number; rev?: number };
const RP_: RP[] = [
  { n: 2001, st: 'Recibido', model: 'iPhone 12', fault: 'pantalla', name: 'Bruno Escalante', at: ago(2), desc: 'Se cayó y el vidrio quedó estrellado, el táctil responde.' },
  { n: 2002, st: 'En diagnóstico', model: 'Galaxy A54', fault: 'carga', name: 'Julieta Maldonado', at: ago(20), desc: 'Carga solo si muevo el cable.' },
  { n: 2003, st: 'Presupuestado', model: 'Redmi Note 12', fault: 'bateria', name: 'Lucía Fernández', user: 'usr-cliente', at: ago(30), desc: 'Se apaga al 30 %.', parts: ['REF-BA-RN12'], labor: ['lab-bateria'], dx: 'Batería con desgaste del 38 %. Se recomienda cambio; el resto del equipo está bien.' },
  { n: 2004, st: 'Aprobado', model: 'iPhone 11', fault: 'bateria', name: 'Gael Prieto', at: ago(52), desc: 'La batería dura dos horas.', parts: ['REF-BA-I11'], labor: ['lab-bateria'], dx: 'Batería al 71 % de salud con picos de consumo. Cambio de batería.' },
  { n: 2005, st: 'En reparación', model: 'Moto G54', fault: 'pantalla', name: 'Silvana Cortés', at: ago(70), desc: 'Pantalla con líneas verdes.', parts: ['REF-PA-G54'], labor: ['lab-pantalla'], dx: 'Panel dañado por golpe. Cambio de módulo completo.' },
  { n: 2006, st: 'Listo', model: 'Galaxy A14', fault: 'carga', name: 'Matías Roldán', at: ago(96), desc: 'No carga.', parts: ['REF-PC-A14'], labor: ['lab-carga'], consumed: true, dx: 'Puerto de carga con pines doblados.', ready: ago(5) },
  { n: 2007, st: 'Entregado', model: 'iPhone 13', fault: 'pantalla', name: 'Lucía Fernández', user: 'usr-cliente', at: ago(380), desc: 'Pantalla rota.', parts: ['REF-PA-I13'], labor: ['lab-pantalla'], consumed: true, dx: 'Cambio de módulo.', del: ago(288) },
  { n: 2008, st: 'Entregado', model: 'iPhone 12', fault: 'bateria', name: 'Lucía Fernández', user: 'usr-cliente', at: ago(200), desc: 'Batería vieja.', parts: ['REF-BA-I12'], labor: ['lab-bateria'], consumed: true, dx: 'Cambio de batería.', del: ago(144) },
  { n: 2009, st: 'Sin reparación', model: 'Galaxy A54', fault: 'agua', name: 'Octavio Lemus', at: ago(160), desc: 'Se mojó en la lluvia y no enciende.', dx: 'Placa con corrosión severa: la reparación no es viable.' },
  { n: 2010, st: 'Sin respuesta', model: 'iPhone 11', fault: 'pantalla', name: 'Dalia Quintero', at: ago(400), desc: 'Pantalla rota.', parts: ['REF-PA-I11'], labor: ['lab-pantalla'], dx: 'Cambio de módulo.' },
  { n: 2011, st: 'Recibido', model: 'iPhone 13', fault: 'pantalla', name: 'Lucía Fernández', user: 'usr-cliente', at: ago(40), desc: 'Garantía de la orden #2007: misma falla.', orig: 2007, war: 1 },
  { n: 2012, st: 'Entregado', model: 'Galaxy A14', fault: 'altavoz', name: 'Nora Villalba', at: ago(1000), desc: 'No se escucha en llamadas.', parts: ['REF-MI-A14'], labor: ['lab-altavoz'], consumed: true, dx: 'Cambio de micrófono.', del: ago(900) },
];
const partReserved = new Map<string, number>();
for (const r of RP_) if (['Aprobado', 'En reparación'].includes(r.st)) for (const c of r.parts ?? []) partReserved.set(c, (partReserved.get(c) ?? 0) + 1);

await ins(products, prodRows.map((p, i) => {
  const [v, b] = prodStock(p, i);
  const res = reserved.get(p[0]) ?? 0;
  return { id: pid(p[0]), sku: p[0], name: p[1], category: p[2], compat: p[3], price: p[4], avgCost: p[5], stockVitrina: v + (res > v + b ? res : 0), stockBodega: b, reserved: res, ...(p[0] === 'SD-256' ? { serial: 'SN-SD256-000871', stockVitrina: 1, stockBodega: 0 } : {}), stockMin: p[6], supplierId: 'sup-a', createdAt: ago(2000 - i) };
}));
await ins(parts, partRows.map((r, i) => ({ id: partId(r[0]), code: r[0], name: r[1], compat: r[2], price: r[3], avgCost: r[4], stock: Math.max(partReserved.get(r[0]) ?? 0, r[5] - (i % 3 === 0 ? 3 : 0)) + (partReserved.get(r[0]) ?? 0), reserved: partReserved.get(r[0]) ?? 0, supplierId: 'sup-b' })));
await ins(labor, [
  { id: 'lab-pantalla', name: 'Cambio de pantalla', fault: 'pantalla', price: 350, minutes: 60 },
  { id: 'lab-bateria', name: 'Cambio de batería', fault: 'bateria', price: 250, minutes: 40 },
  { id: 'lab-carga', name: 'Cambio de puerto de carga', fault: 'carga', price: 300, minutes: 60 },
  { id: 'lab-agua', name: 'Limpieza por humedad', fault: 'agua', price: 450, minutes: 90 },
  { id: 'lab-camara', name: 'Cambio de cámara', fault: 'camara', price: 280, minutes: 45 },
  { id: 'lab-altavoz', name: 'Cambio de altavoz o micrófono', fault: 'altavoz', price: 220, minutes: 40 },
  { id: 'lab-software', name: 'Restauración de software', fault: 'software', price: 200, minutes: 45 },
  { id: 'lab-diag', name: 'Diagnóstico general', fault: 'diagnostico', price: 100, minutes: 20 },
]);

// ---------- Pedidos, partidas y cobros ----------
const oRows: Record<string, unknown>[] = [], iRows: Record<string, unknown>[] = [], pRows: Record<string, unknown>[] = [];
for (const o of O_) {
  const lines = o.items.map(([s, q]) => ({ s, q, price: prodById.get(s)!.p[4], cost: prodById.get(s)!.p[5] }));
  const subtotal = lines.reduce((a, l) => a + l.price * l.q, 0);
  const pct = o.disc ?? 0;
  const dAmt = r2((subtotal * pct) / 100);
  const fee = o.zone ? (subtotal >= FREE_SHIPPING_FROM ? 0 : ZONES[o.zone].fee) : 0;
  const cost = lines.reduce((a, l) => a + l.cost * l.q, 0);
  const total = r2(subtotal - dAmt + fee);
  const taken = ['Entregado', 'Retirado'].includes(o.st);
  oRows.push({
    id: `ped-seed-${o.n}`, number: o.n, channel: o.ch, kind: 'entrega', status: o.st, customerUserId: o.user ?? null, customerName: o.name, customerEmail: o.user ? 'cliente@taller-demo.mx' : '',
    customerPhone: phone(o.n % 90), address: o.zone ? `Calle Ficticia ${o.n % 200}, Col. Muestra` : '', zone: o.zone ?? null, deliveryDay: o.zone ? day(o.dayOff ?? 1) : null, deliveryWindow: o.zone ? o.w : null,
    driverId: o.drv ? 'usr-reparto' : null, deliveryFee: fee, subtotal, discountPct: pct, discountAmount: dAmt, discountStatus: pct ? o.discSt ?? 'aprobado' : 'ninguno', total, costTotal: cost,
    marginFrozen: r2(subtotal - dAmt - cost), paymentMethod: o.pay ?? null, absentCount: o.n === 1005 ? 1 : 0, expiresAt: o.exp === undefined ? null : o.exp, deliveredAt: o.del ?? null, revision: o.rev ?? 0, createdAt: o.at, updatedAt: o.del ?? o.at,
  });
  lines.forEach((l, k) => iRows.push({ id: `it-seed-${o.n}-${k}`, orderId: `ped-seed-${o.n}`, productId: pid(l.s), qty: l.q, unitPrice: r2(l.price * (1 - pct / 100)), unitCost: l.cost, takenFromStock: taken ? 1 : 0 }));
  if (taken) pRows.push({ id: `pay-seed-o${o.n}`, orderId: `ped-seed-${o.n}`, channel: o.ch, method: o.pay ?? 'efectivo', amount: total, actorId: o.ch === 'web' ? 'usr-reparto' : 'usr-mostrador', createdAt: o.del! });
}
await ins(orders, oRows);
await ins(orderItems, iRows);

// ---------- Devoluciones ----------
const item = (n: number, k = 0) => `it-seed-${n}-${k}`;
const unit = (n: number, k = 0) => (iRows.find((r) => r.id === item(n, k))!.unitPrice as number);
await ins(returns, [
  { id: 'dev-seed-1', number: 3001, orderId: 'ped-seed-1009', itemId: item(1009), qty: 1, status: 'Solicitada', reason: 'Me equivoqué de modelo, no la usé.', unused: 1, packaging: 1, customerUserId: null, channel: 'mostrador', createdAt: ago(10), updatedAt: ago(10) },
  { id: 'dev-seed-2', number: 3002, orderId: 'ped-seed-1010', itemId: item(1010), qty: 1, status: 'En revisión', reason: 'La memoria no es compatible con mi celular.', unused: 1, packaging: 1, customerUserId: null, channel: 'whatsapp', createdAt: ago(20), updatedAt: ago(8) },
  { id: 'dev-seed-3', number: 3003, orderId: 'ped-seed-1017', itemId: item(1017), qty: 1, status: 'Cambio realizado', reason: 'Salió con falla de audio.', unused: 1, packaging: 1, customerUserId: null, channel: 'web', refundAmount: unit(1017), disposition: 'proveedor', creditNote: 'NC-3003', reviewNote: 'Defecto de fábrica; se manda al proveedor A.', revision: 3, createdAt: ago(170), updatedAt: ago(150) },
]);
pRows.push({ id: 'pay-seed-r3003', orderId: 'ped-seed-1017', returnId: 'dev-seed-3', channel: 'web', method: 'nota de crédito', amount: -unit(1017), actorId: 'usr-mostrador', createdAt: ago(150) });

// ---------- Reparaciones ----------
const rRows: Record<string, unknown>[] = [], riRows: Record<string, unknown>[] = [];
for (const r of RP_) {
  const est = await estimate(r.model, r.fault);
  const ps = (r.parts ?? []).map((c) => partByCode.get(c)!);
  const ls = (r.labor ?? []).map((l) => ({ id: l, ...({ 'lab-pantalla': ['Cambio de pantalla', 350], 'lab-bateria': ['Cambio de batería', 250], 'lab-carga': ['Cambio de puerto de carga', 300], 'lab-altavoz': ['Cambio de altavoz o micrófono', 220] } as Record<string, [string, number]>)[l] }));
  const quote = r.war ? 0 : ps.reduce((a, p) => a + p[3], 0) + ls.reduce((a, l) => a + (l as unknown as { 1: number })[1], 0);
  const cost = r.consumed ? ps.reduce((a, p) => a + p[4], 0) : 0;
  rRows.push({
    id: `rep-seed-${r.n}`, number: r.n, status: r.st, customerUserId: r.user ?? null, customerName: r.name, customerEmail: r.user ? 'cliente@taller-demo.mx' : '', customerPhone: phone(r.n % 90), model: r.model, fault: r.fault, description: r.desc,
    estimateMin: est?.min ?? null, estimateMax: est?.max ?? null, diagnosis: r.dx ?? '', quoteTotal: ['Recibido', 'En diagnóstico', 'Sin reparación'].includes(r.st) ? 0 : quote, costTotal: cost,
    originalRepairId: r.orig ? `rep-seed-${r.orig}` : null, warranty: r.war ?? 0, approvedAt: ['Aprobado', 'En reparación', 'Listo', 'Entregado'].includes(r.st) ? r.at + 6 * H : null, readyAt: r.ready ?? r.del ?? null, deliveredAt: r.del ?? null, createdAt: r.at, updatedAt: r.del ?? r.at,
  });
  ps.forEach((p, k) => riRows.push({ id: `ri-seed-${r.n}-p${k}`, repairId: `rep-seed-${r.n}`, kind: 'refaccion', refId: partId(p[0]), name: p[1], qty: 1, unitPrice: r.war ? 0 : p[3], unitCost: r.consumed ? p[4] : 0, consumed: r.consumed ? 1 : 0 }));
  ls.forEach((l, k) => riRows.push({ id: `ri-seed-${r.n}-l${k}`, repairId: `rep-seed-${r.n}`, kind: 'mano_obra', refId: l.id, name: (l as unknown as { 0: string })[0], qty: 1, unitPrice: r.war ? 0 : (l as unknown as { 1: number })[1], unitCost: 0, consumed: 0 }));
  if (r.st === 'Entregado' && quote > 0) pRows.push({ id: `pay-seed-r${r.n}`, repairId: `rep-seed-${r.n}`, channel: 'taller', method: 'efectivo', amount: quote, actorId: 'usr-mostrador', createdAt: r.del! });
}
await ins(repairOrders, rRows);
await ins(repairItems, riRows);
await ins(payments, pRows);

// ---------- Cierre de caja y propuestas (dos actores distintos: mostrador propone, administración revisa) ----------
const closeAt = ago(16);
const cashBefore = pRows.filter((p) => p.method === 'efectivo' && (p.createdAt as number) <= closeAt && (p.createdAt as number) > closeAt - 30 * H).reduce((a, p) => a + (p.amount as number), 0);
await ins(cashClosings, [{ id: 'cierre-seed-1', day: dayOf(closeAt), registered: r2(cashBefore), counted: r2(cashBefore - 50), difference: -50, reason: 'Faltante: vuelto mal dado en una venta de la tarde.', actorId: 'usr-mostrador', createdAt: closeAt }]);
await ins(proposals, [
  { id: 'prop-seed-1', type: 'transferencia', entity: 'producto', entityId: pid('AUD-TWS'), qty: 2, note: 'Pasar 2 de bodega a vitrina', status: 'pendiente', proposedBy: 'usr-mostrador', createdAt: ago(6), updatedAt: ago(6) },
  { id: 'prop-seed-2', type: 'transferencia', entity: 'producto', entityId: pid('CAR-30W'), qty: 3, note: 'Pasar 3 de bodega a vitrina', status: 'rechazada', proposedBy: 'usr-mostrador', reviewedBy: 'usr-admin', reviewNote: 'Hace falta en bodega para los pedidos web de esta semana.', createdAt: ago(40), updatedAt: ago(30) },
  { id: 'prop-seed-3', type: 'ajuste_cierre', entity: 'caja', entityId: 'cierre-seed-1', amount: 50, note: 'Ajustar el faltante de $50 del cierre (se encontró el comprobante).', status: 'pendiente', proposedBy: 'usr-mostrador', createdAt: ago(4), updatedAt: ago(4) },
]);

// ---------- Comandos semilla: explican el pedido #1001 (5 aplicados con revisiones 0→4, 1 rechazado) ----------
const o1001 = 'ped-seed-1001';
const cm = (k: number, type: string, actor: string, at: number, exp: number | null, status: string, result: object, data: object = {}) => ({
  id: `cmd-seed-${k}`, type, entity: 'pedido', entityId: o1001, actor, at, expectedRevision: exp, data: JSON.stringify(data), dataHash: `seed-${k}`, status, result: JSON.stringify(result),
});
await ins(commands, [
  cm(1, 'crear_pedido', 'usr-cliente', ago(144), null, 'aplicado', { message: 'Pedido creado.', result: { orderId: o1001, number: 1001 } }, { channel: 'web', items: ['FUN-I13', 'VID-I13'] }),
  cm(2, 'pedido_confirmar', 'usr-mostrador', ago(143), 0, 'aplicado', { message: 'Pedido #1001 confirmado.' }, { action: 'confirmar' }),
  cm(3, 'pedido_preparar', 'usr-mostrador', ago(142), 1, 'aplicado', { message: 'Pedido #1001 preparado.' }, { action: 'preparar' }),
  cm(4, 'pedido_despachar', 'usr-reparto', ago(121), 2, 'aplicado', { message: 'Pedido #1001 en reparto.' }, { action: 'despachar' }),
  cm(5, 'pedido_entregar', 'usr-reparto', ago(120), 3, 'aplicado', { message: 'Pedido #1001 entregado y cobrado.' }, { action: 'entregar', method: 'efectivo' }),
  cm(6, 'pedido_cancelar', 'usr-mostrador', ago(119), 1, 'rechazado', { message: 'Alguien cambió este registro antes que vos. Recargá la pantalla y volvé a intentar.', code: 'stale' }, { action: 'cancelar' }),
]);
const ev = (k: number, from: string, to: string, effect: string, at: number) => ({ id: `evt-seed-${k}`, commandId: `cmd-seed-${k}`, entity: 'pedido', entityId: o1001, fromState: from, toState: to, effect, reason: '', at });
await ins(events, [
  ev(1, '', 'Pendiente de confirmación', 'Pedido creado, 2 producto(s) reservados', ago(144)),
  ev(2, 'Pendiente de confirmación', 'Confirmado', 'Reserva confirmada', ago(143)),
  ev(3, 'Confirmado', 'Preparado', 'Asignado a la ruta de reparto', ago(142)),
  ev(4, 'Preparado', 'En reparto', 'Salió con el repartidor', ago(121)),
  ev(5, 'En reparto', 'Entregado', 'Cobro efectivo; stock descontado', ago(120)),
]);
console.log('seed listo: 60 productos, 25 refacciones, 17 pedidos, 12 reparaciones, 5 usuarios de prueba');
