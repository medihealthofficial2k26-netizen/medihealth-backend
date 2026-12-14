import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Doctor } from './entities/doctor.entity';
import { DoctorAppointment } from './entities/doctor-appointment.entity';
import { HealthPackage } from './entities/health-package.entity';
import { HealthPackageBooking } from './entities/health-package-booking.entity';
import { EmergencyRequest } from './entities/emergency-request.entity';
import { ContactMessage } from './entities/contact-message.entity';
import { AmbulanceProvider } from './entities/ambulance-provider.entity';
import { PathologyLab } from './entities/pathology-lab.entity';
import { LabTestRate } from './entities/lab-test-rate.entity';
import { BloodTestRequest } from './entities/blood-test-request.entity';
import { DiagnosticCenter } from './entities/diagnostic-center.entity';
import { DiagnosticTest } from './entities/diagnostic-test.entity';
import { DiagnosticBooking } from './entities/diagnostic-booking.entity';
import { ServiceProvider } from './entities/service-provider.entity';
import { ServiceProviderBooking } from './entities/service-provider-booking.entity';
import { HealthcareController } from './healthcare.controller';
import { HealthcareService } from './healthcare.service';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Doctor,
      DoctorAppointment,
      HealthPackage,
      HealthPackageBooking,
      EmergencyRequest,
      ContactMessage,
      AmbulanceProvider,
      PathologyLab,
      LabTestRate,
      BloodTestRequest,
      DiagnosticCenter,
      DiagnosticTest,
      DiagnosticBooking,
      ServiceProvider,
      ServiceProviderBooking,
    ]),
    NotificationsModule,
  ],
  controllers: [HealthcareController],
  providers: [HealthcareService],
  exports: [HealthcareService, TypeOrmModule],
})
export class HealthcareModule {}
