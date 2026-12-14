import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from '../catalog/entities/store.entity';
import { StoreOperatingHour } from './entities/store-operating-hour.entity';
import { StoreDocument } from './entities/store-document.entity';
import { StoreSettlement } from './entities/store-settlement.entity';
import { StoreDeliveryConfig } from './entities/store-delivery-config.entity';
import { MargSyncConfig } from './entities/marg-sync-config.entity';
import { MargSyncLog } from './entities/marg-sync-log.entity';
import { StoresService } from './stores.service';
import { StoresController } from './stores.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Store,
      StoreOperatingHour,
      StoreDocument,
      StoreSettlement,
      StoreDeliveryConfig,
      MargSyncConfig,
      MargSyncLog,
    ]),
    NotificationsModule,
  ],
  controllers: [StoresController],
  providers: [StoresService],
  exports: [StoresService, TypeOrmModule],
})
export class StoresModule {}
