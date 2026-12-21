import { sweepExpired } from '@/lib/shop/orders';

// Libera las reservas de pedidos web sin confirmar pasadas las 24 h. Es seguro repetirlo: solo toca lo vencido.
export async function POST() {
  const n = await sweepExpired();
  console.log('cron expire-orders', n);
  return Response.json({ expired: n });
}
