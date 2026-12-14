import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SnakeNamingStrategy } from '../common/strategies/snake-naming.strategy';
import { buildPostgresConnectionConfig } from './db-config.util';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const pgConfig = buildPostgresConnectionConfig((key) =>
          configService.get<string>(key),
        );
        return {
          type: 'postgres',
          ...pgConfig,
          entities: [__dirname + '/../**/*.entity{.ts,.js}'],
          migrations: [__dirname + '/migrations/*{.ts,.js}'],
          namingStrategy: new SnakeNamingStrategy(),
          autoLoadEntities: true,
          synchronize: false,
          logging: configService.get<string>('DB_LOGGING') === 'true' ? true : ['error'],
        };
      },
    }),
  ],
})
export class DatabaseModule {}
