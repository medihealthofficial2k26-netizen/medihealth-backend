import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Prescription } from './entities/prescription.entity';
import { DigitizedPrescription } from './entities/digitized-prescription.entity';
import { DigitizedPrescriptionItem } from './entities/digitized-prescription-item.entity';
import { PrescriptionRejectionReason } from './entities/prescription-rejection-reason.entity';
import { PrescriptionReview } from './entities/prescription-review.entity';
import { PrescriptionRefill } from './entities/prescription-refill.entity';
import { OrderPrescription } from './entities/order-prescription.entity';
import { Order } from '../orders/entities/order.entity';
import { PrescriptionsService } from './prescriptions.service';
import { PrescriptionsController } from './prescriptions.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Prescription,
      DigitizedPrescription,
      DigitizedPrescriptionItem,
      PrescriptionRejectionReason,
      PrescriptionReview,
      PrescriptionRefill,
      OrderPrescription,
      Order,
    ]),
    NotificationsModule,
  ],
  controllers: [PrescriptionsController],
  providers: [PrescriptionsService],
  exports: [PrescriptionsService, TypeOrmModule],
})
export class PrescriptionsModule {}
