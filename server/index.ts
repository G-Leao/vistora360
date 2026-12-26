import bcrypt from 'bcryptjs';
import { createApp } from './app.js';
import { MemoryStore, PgStore, type Store } from './store.js';
import { billingProviderFromEnv } from './billing.js';

const port = Number(process.env.PORT ?? 3333);
const jwtSecret = process.env.JWT_SECRET ?? 'vistora360-dev-secret-change-me';
if (!process.env.JWT_SECRET) {
  console.warn('[vistora360] JWT_SECRET não definido: usando segredo de desenvolvimento.');
}

let store: Store;
if (process.env.DATABASE_URL) {
  store = new PgStore(process.env.DATABASE_URL);
  console.log('[vistora360] persistência: PostgreSQL');
} else {
  store = new MemoryStore();
  console.log('[vistora360] persistência: memória (defina DATABASE_URL para PostgreSQL)');
  if (process.env.SEED_DEMO !== '0') {
    const agency = await store.createAgency('Imobiliária Demo', 'demo@vistora360.dev');
    await store.createUser({
      agencyId: agency.id,
      name: 'Conta Demo',
      email: 'demo@vistora360.dev',
      passwordHash: await bcrypt.hash('Demo@2026', 10),
    });
    await store.updateAgency(agency.id, { contactPhone: '+55 42 99999-0000' });
    await store.updateSubscription(agency.id, {
      planId: 'profissional',
      status: 'active',
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      provider: null,
      providerSubscriptionId: null,
    });
    const room = (
      id: string, name: string, description: string, planX: number, planY: number,
      entryYaw: number, planAngle: number,
      hotspots: { id: string; targetRoomId: string; yaw: number; pitch: number }[],
    ) => ({ id, name, description, image: `/demo/${id}.svg`, planX, planY, entryYaw, planAngle, hotspots });
    await store.createProperty({
      agencyId: agency.id,
      name: 'Apartamento Aurora',
      description: '65 m² · 1 suíte · sala integrada com varanda',
      status: 'published',
      slug: 'apartamento-aurora',
      tour: {
        id: 'tour-demo-aurora',
        name: 'Apartamento Aurora',
        description: '65 m² · 1 suíte · sala integrada com varanda',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        rooms: [
          room('sala', 'Sala de estar', 'Integrada com jantar e varanda', 27, 69, -14, 180, [
            { id: 'sala-cozinha', targetRoomId: 'cozinha', yaw: 126, pitch: -11 },
            { id: 'sala-quarto', targetRoomId: 'quarto', yaw: -166, pitch: -11 },
          ]),
          room('cozinha', 'Cozinha', 'Ilha com bancada e armários sob medida', 74, 69, 0, 180, [
            { id: 'cozinha-sala', targetRoomId: 'sala', yaw: 124, pitch: -11 },
          ]),
          room('quarto', 'Quarto', 'Suíte com closet e home office', 27, 27, -32, 0, [
            { id: 'quarto-banheiro', targetRoomId: 'banheiro', yaw: -26, pitch: -11 },
            { id: 'quarto-sala', targetRoomId: 'sala', yaw: 168, pitch: -11 },
          ]),
          room('banheiro', 'Banheiro', 'Box de vidro e bancada suspensa', 74, 27, 0, 0, [
            { id: 'banheiro-quarto', targetRoomId: 'quarto', yaw: 162, pitch: -11 },
          ]),
        ],
      },
    });
    console.log('[vistora360] conta demo: demo@vistora360.dev / Demo@2026');
    console.log('[vistora360] tour público demo: /tour/apartamento-aurora');
  }
}

createApp(store, jwtSecret, { publicWebUrl: process.env.PUBLIC_WEB_URL, billing: billingProviderFromEnv() }).listen(port, () => {
  console.log(`[vistora360] API em http://localhost:${port}/api/v1`);
});
