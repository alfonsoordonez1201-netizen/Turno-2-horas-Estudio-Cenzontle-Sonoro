import { Badge } from '@/components/ui';
import { ActionForm } from '@/components/action-form';
import type { Outcome } from '@/lib/shop/core';

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'gray';
const T: Record<string, Tone> = {
  'Pendiente de confirmación': 'amber', Confirmado: 'blue', Preparado: 'blue', 'En reparto': 'blue', Entregado: 'green', Retirado: 'green', Vencido: 'red', Cancelado: 'red',
  Recibido: 'gray', 'En diagnóstico': 'blue', Presupuestado: 'amber', Aprobado: 'blue', 'En reparación': 'blue', Listo: 'green', 'Sin reparación': 'red', 'Sin respuesta': 'red',
  Solicitada: 'amber', 'En revisión': 'blue', Aceptada: 'green', Rechazada: 'red', 'Cambio realizado': 'green',
  pendiente: 'amber', aplicada: 'green', rechazada: 'red', aplicado: 'green', rechazado: 'red',
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={T[status] ?? 'gray'}>{status}</Badge>;

type Action = (prev: Outcome | null, fd: FormData) => Promise<Outcome>;
const btn = {
  primary: 'inline-flex min-h-10 items-center justify-center rounded-md bg-brand px-3 py-2 text-sm font-bold text-white hover:bg-brand-dark focus-visible:ring-2 focus-visible:ring-brand/40',
  ok: 'inline-flex min-h-10 items-center justify-center rounded-md bg-accent px-3 py-2 text-sm font-bold text-ink ring-1 ring-ok-ink/30 hover:brightness-95',
  danger: 'inline-flex min-h-10 items-center justify-center rounded-md border border-danger px-3 py-2 text-sm font-bold text-danger hover:bg-danger/10',
  plain: 'inline-flex min-h-10 items-center justify-center rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 hover:border-brand',
};
export const sel = 'min-h-10 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm';

/** Un botón que ejecuta una acción del negocio sobre un registro (lleva su revisión). Con `children`, campos extra antes del botón. */
export function Act(props: { action: Action; hidden: Record<string, string | number>; label: string; tone?: keyof typeof btn; children?: React.ReactNode }) {
  return (
    <ActionForm action={props.action} hidden={props.hidden} className="inline-flex flex-wrap items-center gap-2">
      {props.children}
      <button type="submit" className={btn[props.tone ?? 'primary']}>{props.label}</button>
    </ActionForm>
  );
}
export const PAY_METHODS = (
  <select name="method" className={sel} defaultValue="efectivo" aria-label="Medio de pago">
    <option value="efectivo">Efectivo</option>
    <option value="tarjeta">Tarjeta</option>
    <option value="transferencia">Transferencia</option>
  </select>
);
export const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-zinc-300 font-code text-xs uppercase tracking-wide text-zinc-600">
          {head.map((h, i) => (
            <th key={h + i} className={`py-2 pr-3 font-semibold ${i > 1 ? 'hidden sm:table-cell' : ''}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-200">{children}</tbody>
    </table>
  </div>
);
