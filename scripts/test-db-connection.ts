/**
 * Quick PostgreSQL connection test.
 * Usage: npx ts-node scripts/test-db-connection.ts
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
import { Client } from 'pg';

dotenv.config({ path: path.join(__dirname, '../.env') });

async function main() {
  const config = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE || 'postgres',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  };

  console.log('Testing connection to PostgreSQL...');
  console.log(`  host: ${config.host}:${config.port}`);
  console.log(`  user: ${config.user}`);
  console.log(`  database: ${config.database}`);

  const client = new Client(config);

  try {
    await client.connect();
    const version = await client.query('SELECT version()');
    console.log('\n✓ Connected successfully');
    console.log(`  ${version.rows[0].version.split(',')[0]}`);

    const dbExists = await client.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [process.env.DB_DATABASE],
    );

    if (dbExists.rowCount === 0 && process.env.DB_DATABASE !== 'postgres') {
      console.log(`\nDatabase "${process.env.DB_DATABASE}" does not exist. Creating...`);
      await client.query(`CREATE DATABASE ${process.env.DB_DATABASE}`);
      console.log(`✓ Database "${process.env.DB_DATABASE}" created`);
    }

    await client.end();

    // Reconnect to target database for extension checks
    const dbClient = new Client({ ...config, database: process.env.DB_DATABASE });
    await dbClient.connect();

    const postgis = await dbClient.query(
      `SELECT EXISTS(SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') AS available`,
    );
    const postgisInstalled = await dbClient.query(
      `SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS installed`,
    );

    console.log(`\nPostGIS available: ${postgis.rows[0].available}`);
    console.log(`PostGIS installed: ${postgisInstalled.rows[0].installed}`);

    if (!postgisInstalled.rows[0].installed) {
      try {
        await dbClient.query('CREATE EXTENSION IF NOT EXISTS postgis');
        await dbClient.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
        console.log('✓ PostGIS and pg_trgm extensions enabled');
      } catch (err: any) {
        console.error('\n✗ PostGIS not installed on this PostgreSQL server.');
        console.error('  Install from: https://download.osgeo.org/postgis/windows/pg18/');
        console.error(`  Error: ${err.message}`);
        process.exit(1);
      }
    } else {
      const pgVer = await dbClient.query('SELECT PostGIS_Version()');
      console.log(`  PostGIS version: ${pgVer.rows[0].postgis_version}`);
    }

    await dbClient.end();
    console.log('\n✓ Database is ready for migrations. Run: npm run migration:run');
  } catch (err: any) {
    console.error('\n✗ Connection failed');
    console.error(`  ${err.message}`);
    if (err.code === '28P01') {
      console.error('  → Wrong password. Update DB_PASSWORD in .env');
    }
    if (err.code === '3D000') {
      console.error(`  → Database "${process.env.DB_DATABASE}" does not exist.`);
    }
    if (err.code === 'ECONNREFUSED') {
      console.error('  → PostgreSQL service is not running. Start postgresql-x64-18 in services.msc');
    }
    process.exit(1);
  }
}

main();
