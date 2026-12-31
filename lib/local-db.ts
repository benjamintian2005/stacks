import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { PrismaClient } from './generated/prisma';
import { LOCAL_DIR, LOCAL_USER_ID } from './local-mode';

/** Opens (or creates) the local database and brings it up to date with prisma/migrations. */
export async function openLocalDb(dataDir = path.join(process.cwd(), LOCAL_DIR, 'db')): Promise<PrismaClient> {
  if (!dataDir.startsWith('memory://')) await mkdir(path.dirname(dataDir), { recursive: true });
  const pg = await PGlite.create(dataDir);

  await pg.exec('CREATE TABLE IF NOT EXISTS "_local_migrations" (name TEXT PRIMARY KEY)');
  const applied = new Set((await pg.query<{ name: string }>('SELECT name FROM "_local_migrations"')).rows.map((row) => row.name));
  const migrations = path.join(process.cwd(), 'prisma', 'migrations');
  const names = (await readdir(migrations, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  for (const name of names.sort()) {
    if (applied.has(name)) continue;
    await pg.exec(await readFile(path.join(migrations, name, 'migration.sql'), 'utf8'));
    await pg.query('INSERT INTO "_local_migrations" (name) VALUES ($1)', [name]);
  }

  const db = new PrismaClient({ adapter: new PrismaPGlite(pg) });
  await db.profile.upsert({
    where: { id: LOCAL_USER_ID },
    update: { isModerator: true },
    create: { id: LOCAL_USER_ID, username: 'me', displayName: 'Me', isModerator: true },
  });
  return db;
}
