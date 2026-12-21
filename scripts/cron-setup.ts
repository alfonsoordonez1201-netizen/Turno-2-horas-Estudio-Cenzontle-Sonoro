import { totalum } from 'totalum-sdk';

// Una vez: registra el aviso por hora que libera las reservas vencidas. Uso: npx tsx scripts/cron-setup.ts <url-base> [dev|live]
const base = process.argv[2] ?? process.env.NEXT_PUBLIC_APP_URL;
const env = (process.argv[3] ?? 'dev') as 'dev' | 'live';
const job = await totalum.cron.create({ name: 'expire-orders', env, schedule: '0 * * * *', request: { method: 'POST', url: `${base}/api/cron/expire-orders` } });
console.log('cron creado', job.id);
