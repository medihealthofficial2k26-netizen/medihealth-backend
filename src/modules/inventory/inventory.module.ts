import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { StoreInventory } from './entities/store-inventory.entity';
import { InventoryBatch } from './entities/inventory-batch.entity';
import { StockLedger } from './entities/stock-ledger.entity';
import { InventoryReservation } from './entities/inventory-reservation.entity';
import { MargItemMapping } from './entities/marg-item-mapping.entity';
import { Medicine } from '../catalog/entities/medicine.entity';
import { CatalogModule } from '../catalog/catalog.module';
import { HmacMiddleware } from '../../common/middleware/hmac.middleware';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StoreInventory,
      InventoryBatch,
      StockLedger,
      InventoryReservation,
      MargItemMapping,
      Medicine,
    ]),
    CatalogModule,
  ],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService, TypeOrmModule],
})
export class InventoryModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // In production, HMAC signature checking applies on automated sync requests
    consumer
      .apply(HmacMiddleware)
      .forRoutes('inventory/sync/:storeId');
  }
}
