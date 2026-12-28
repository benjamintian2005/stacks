import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Migrate needs a direct (non-pooled) connection; the app itself uses the pooled DATABASE_URL via
// the Neon driver adapter in lib/db.ts. Left out when unset, so `prisma generate` (which runs on
// every `npm install`) works on a fresh clone with no database configured.
const url = process.env.DATABASE_URL_UNPOOLED;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  ...(url ? { datasource: { url } } : {}),
});
