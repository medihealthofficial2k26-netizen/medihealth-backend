import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { SnakeNamingStrategy } from '../common/strategies/snake-naming.strategy';
import { buildPostgresConnectionConfig } from './db-config.util';

// Load environmental variables for database migration commands
dotenv.config({ path: path.join(__dirname, '../../.env') });

const pgConfig = buildPostgresConnectionConfig();

export const AppDataSource = new DataSource({
  type: 'postgres',
  ...pgConfig,
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true' ? true : ['error'],
  namingStrategy: new SnakeNamingStrategy(),
  entities: [path.join(__dirname, '/../**/*.entity{.ts,.js}')],
  migrations: [path.join(__dirname, '/migrations/*{.ts,.js}')],
});
