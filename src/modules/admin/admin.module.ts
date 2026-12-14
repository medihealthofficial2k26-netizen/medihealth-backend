import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { Store } from '../catalog/entities/store.entity';
import { StoreDocument } from '../stores/entities/store-document.entity';
import { Medicine } from '../catalog/entities/medicine.entity';
import { MedicineImage } from '../catalog/entities/medicine-image.entity';
import { Brand } from '../catalog/entities/brand.entity';
import { Composition } from '../catalog/entities/composition.entity';
import { StoreInventory } from '../inventory/entities/store-inventory.entity';
import { Order } from '../orders/entities/order.entity';
import { Prescription } from '../prescriptions/entities/prescription.entity';
import { Payment } from '../payments/entities/payment.entity';
import { User } from '../auth/entities/user.entity';
import { Role } from '../auth/entities/role.entity';
import { SystemSetting } from '../notifications/entities/system-setting.entity';
import { UnavailableMedicineRequest } from '../orders/entities/unavailable-medicine-request.entity';
import { Doctor } from '../healthcare/entities/doctor.entity';
import { DoctorAppointment } from '../healthcare/entities/doctor-appointment.entity';
import { AmbulanceProvider } from '../healthcare/entities/ambulance-provider.entity';
import { EmergencyRequest } from '../healthcare/entities/emergency-request.entity';
import { PathologyLab } from '../healthcare/entities/pathology-lab.entity';
import { BloodTestRequest } from '../healthcare/entities/blood-test-request.entity';
import { DiagnosticCenter } from '../healthcare/entities/diagnostic-center.entity';
import { DiagnosticTest } from '../healthcare/entities/diagnostic-test.entity';
import { DiagnosticBooking } from '../healthcare/entities/diagnostic-booking.entity';
import { ServiceProvider } from '../healthcare/entities/service-provider.entity';
import { ServiceProviderBooking } from '../healthcare/entities/service-provider-booking.entity';
import { DeliveryAgent } from '../logistics/entities/delivery-agent.entity';
import { Delivery } from '../logistics/entities/delivery.entity';
import { DeliveryStatusHistory } from '../logistics/entities/delivery-status-history.entity';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Store,
      StoreDocument,
      Medicine,
      MedicineImage,
      Brand,
      Composition,
      StoreInventory,
      Order,
      Prescription,
      Payment,
      User,
      Role,
      SystemSetting,
      UnavailableMedicineRequest,
      Doctor,
      DoctorAppointment,
      AmbulanceProvider,
      EmergencyRequest,
      PathologyLab,
      BloodTestRequest,
      DiagnosticCenter,
      DiagnosticTest,
      DiagnosticBooking,
      ServiceProvider,
      ServiceProviderBooking,
      DeliveryAgent,
      Delivery,
      DeliveryStatusHistory,
    ]),
    NotificationsModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
