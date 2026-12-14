import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { InventoryReservation } from '../inventory/entities/inventory-reservation.entity';
import { StockLedger } from '../inventory/entities/stock-ledger.entity';
import { InventoryProcessor, OrdersProcessor } from './processors/inventory.processor';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const host = config.get<string>('REDIS_HOST') || '127.0.0.1';
        const port = Number(config.get<number>('REDIS_PORT')) || 6379;

        return {
          createClient: (type: string, redisOpts?: any) => {
            const client = new Redis({
              host,
              port,
              ...redisOpts,
              lazyConnect: true,
              maxRetriesPerRequest: null,
              enableReadyCheck: false,
              enableOfflineQueue: false,
              retryStrategy: (times: number) => {
                if (times > 1) return null; // Do not spam retries if Redis is not running locally
                return 1000;
              },
            });

            // Prevent unhandled error crashes when Redis server is offline
            client.on('error', (err: any) => {
              if (err.code === 'ECONNREFUSED' || err.message?.includes('ECONNREFUSED')) {
                // Redis is offline; suppress crash and log gentle notification
                return;
              }
              console.warn(`[Redis Client Warning (${type})]:`, err.message);
            });

            return client;
          },
        };
      },
    }),
    BullModule.registerQueue({ name: 'inventory' }, { name: 'orders' }),
    TypeOrmModule.forFeature([InventoryReservation, StockLedger]),
  ],
  providers: [InventoryProcessor, OrdersProcessor],
  exports: [BullModule],
})
export class WorkersModule {}
