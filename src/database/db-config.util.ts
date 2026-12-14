export interface PostgresEnvConfig {
  url?: string;
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  database?: string;
  ssl: boolean | { rejectUnauthorized: boolean };
}

export function buildPostgresConnectionConfig(
  getEnv: (key: string) => string | undefined = (key) => process.env[key],
): PostgresEnvConfig {
  const databaseUrl = getEnv('DATABASE_URL')?.trim();
  const useSsl =
    getEnv('DB_SSL') === 'true' ||
    Boolean(databaseUrl && /sslmode=require|neon\.tech/i.test(databaseUrl));
  const ssl = useSsl ? { rejectUnauthorized: false } : false;

  if (databaseUrl) {
    return {
      url: databaseUrl,
      ssl,
    };
  }

  return {
    host: getEnv('DB_HOST'),
    port: parseInt(getEnv('DB_PORT') || '5432', 10),
    username: getEnv('DB_USERNAME'),
    password: getEnv('DB_PASSWORD'),
    database: getEnv('DB_DATABASE'),
    ssl,
  };
}
