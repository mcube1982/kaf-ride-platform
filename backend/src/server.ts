import http from 'http';
import { config } from './config';
import { createDatabase } from './db/database';
import { seedDatabase } from './db/seed';
import { RealtimeService } from './services/realtime';
import { createApp } from './app';

async function bootstrap() {
  const db = createDatabase();
  await db.initSchema();
  await seedDatabase(db);

  const realtime = new RealtimeService();
  const app = createApp(db, realtime);
  const httpServer = http.createServer(app);
  realtime.attach(httpServer, db);

  httpServer.listen(config.port, () => {
    console.log('');
    console.log('==========================================================');
    console.log('   KAF Motorbike & Parcel Platform — Backend API Ready');
    console.log('==========================================================');
    console.log(`   REST API:   http://localhost:${config.port}/api/v1`);
    console.log(`   Health:     http://localhost:${config.port}/health`);
    console.log(`   WebSockets: ws://localhost:${config.port}`);
    console.log(`   Database:   ${db.client.toUpperCase()} (${db.client === 'sqlite' ? config.sqlitePath : 'PostgreSQL'})`);
    console.log(`   Payments:   ${config.paymentProvider.toUpperCase()} (Currency: GHS)`);
    console.log('==========================================================');
    console.log('');
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start KAF backend:', err);
  process.exit(1);
});
