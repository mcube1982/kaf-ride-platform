import { createDatabase } from './database';
import { seedDatabase } from './seed';

async function main() {
  const db = createDatabase();
  await db.initSchema();
  await seedDatabase(db);
  console.log(`KAF database initialized and seeded successfully (${db.client}).`);
  await db.close();
}

main().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
