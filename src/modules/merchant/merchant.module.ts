import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MerchantController } from './merchant.controller';
import { MerchantService } from './merchant.service';
import { Store } from '../catalog/entities/store.entity';
import { Medicine } from '../catalog/entities/medicine.entity';
import { MedicineImage } from '../catalog/entities/medicine-image.entity';
import { Brand } from '../catalog/entities/brand.entity';
import { Composition } from '../catalog/entities/composition.entity';
import { TherapeuticClass } from '../catalog/entities/therapeutic-class.entity';
import { StoreInventory } from '../inventory/entities/store-inventory.entity';
import { InventoryBatch } from '../inventory/entities/inventory-batch.entity';
import { Order } from '../orders/entities/order.entity';
import { Prescription } from '../prescriptions/entities/prescription.entity';
import { PrescriptionReview } from '../prescriptions/entities/prescription-review.entity';
import { MargSyncLog } from '../stores/entities/marg-sync-log.entity';
import { MargSyncConfig } from '../stores/entities/marg-sync-config.entity';
import { StoreDocument } from '../stores/entities/store-document.entity';
import { Invoice } from '../payments/entities/invoice.entity';
import { User } from '../auth/entities/user.entity';
import { Role } from '../auth/entities/role.entity';
import { DeliveryAgent } from '../logistics/entities/delivery-agent.entity';
import { Delivery } from '../logistics/entities/delivery.entity';
import { DeliveryStatusHistory } from '../logistics/entities/delivery-status-history.entity';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Store,
      Medicine,
      MedicineImage,
      Brand,
      Composition,
      TherapeuticClass,
      StoreInventory,
      InventoryBatch,
      Order,
      Prescription,
      PrescriptionReview,
      MargSyncLog,
      MargSyncConfig,
      StoreDocument,
      Invoice,
      User,
      Role,
      DeliveryAgent,
      Delivery,
      DeliveryStatusHistory,
    ]),
    NotificationsModule,
  ],
  controllers: [MerchantController],
  providers: [MerchantService],
  exports: [MerchantService],
})
export class MerchantModule {}
