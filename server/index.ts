import bcrypt from 'bcryptjs';
import { createApp } from './app.js';
import { MemoryStore, PgStore, type Store } from './store.js';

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
    const agency = await store.createAgency('Imobiliária Demo');
    await store.createUser({
      agencyId: agency.id,
      name: 'Conta Demo',
      email: 'demo@vistora360.dev',
      passwordHash: await bcrypt.hash('Demo@2026', 10),
    });
    console.log('[vistora360] conta demo: demo@vistora360.dev / Demo@2026');
  }
}

createApp(store, jwtSecret).listen(port, () => {
  console.log(`[vistora360] API em http://localhost:${port}/api/v1`);
});
