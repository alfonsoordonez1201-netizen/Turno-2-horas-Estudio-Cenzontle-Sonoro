import { currentSession } from '@/lib/auth';
import { roleOf } from '@/lib/shop/core';
import { returnRows, rotationRows, salesRows } from '@/lib/shop/reports';

const esc = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(request: Request) {
  const session = await currentSession();
  if (!session) return Response.json({ error: 'Iniciá sesión.' }, { status: 401 });
  if ((await roleOf(session.user)) !== 'admin') return Response.json({ error: 'Solo administración puede exportar.' }, { status: 403 });
  const url = new URL(request.url);
  const days = [7, 30, 90].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
  const report = url.searchParams.get('report') ?? 'ventas';
  const rows: Record<string, unknown>[] = report === 'rotacion' ? await rotationRows(days) : report === 'devoluciones' ? await returnRows(days) : await salesRows(days);
  if (!['ventas', 'margen', 'rotacion', 'devoluciones'].includes(report)) return Response.json({ error: 'Informe desconocido.' }, { status: 400 });
  const COLS: Record<string, string> = { rotacion: 'sku,producto,vendidas,stock,rotacion', devoluciones: 'numero,fecha,canal,estado,destino,monto' };
  const head = (COLS[report] ?? 'tipo,numero,fecha,canal,medio,monto,entrega,costo,margen').split(',');
  const csv = '﻿' + [head.join(','), ...rows.map((r) => head.map((h) => esc(r[h])).join(','))].join('\n');
  console.log('export', report, days, rows.length);
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${report}-${days}d.csv"` } });
}
