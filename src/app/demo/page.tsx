import { notFound } from 'next/navigation';

import { AppPage, Card } from '@/components/ui';

export const metadata = { title: 'Cuentas de prueba' };
const USERS = [['admin@taller-demo.mx', 'Administración'], ['mostrador@taller-demo.mx', 'Mostrador'], ['tecnico@taller-demo.mx', 'Técnico'], ['reparto@taller-demo.mx', 'Reparto'], ['cliente@taller-demo.mx', 'Cliente']];

export default function Page() {
  if (process.env.TOTALUM_ENV === 'live') notFound();
  return (
    <AppPage title="Cuentas de prueba" description="Solo en la vista previa. Contraseña de todas: Taller2026!">
      <Card>
        <ul className="divide-y divide-zinc-200">{USERS.map(([e, r]) => <li key={e} className="flex justify-between gap-3 py-2"><span className="font-code text-sm">{e}</span><b>{r}</b></li>)}</ul>
      </Card>
    </AppPage>
  );
}
