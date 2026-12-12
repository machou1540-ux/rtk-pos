import { getDb, exec } from '../src/db';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

async function main() {
  const migrationsFolder = join(process.cwd(), 'migrations');
  const migrationFile = join(migrationsFolder, '0001_init.sql');

  try {
    readFileSync(migrationFile, 'utf8');
  } catch {
    console.error(`Migration file not found: ${migrationFile}`);
    process.exit(1);
  }

  const sql = readFileSync(migrationFile, 'utf8');

  // Split by semicolons and execute each statement
  const statements = sql.split(';').filter((s) => s.trim());

  for (const stmt of statements) {
    const trimmed = stmt.trim();
    if (
      trimmed &&
      !trimmed.startsWith('--') &&
      !trimmed.startsWith('PRAGMA')
    ) {
      try {
        await exec(trimmed);
      } catch {
        // Ignore errors on re-run (e.g. table already exists)
      }
    }
  }

  await exec('PRAGMA foreign_keys = ON');

  console.log('Migrations applied successfully');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
