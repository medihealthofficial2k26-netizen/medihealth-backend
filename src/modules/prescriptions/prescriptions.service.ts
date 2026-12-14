import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Prescription } from './entities/prescription.entity';
import { PrescriptionRejectionReason } from './entities/prescription-rejection-reason.entity';
import { PrescriptionReview } from './entities/prescription-review.entity';
import { DigitizedPrescription } from './entities/digitized-prescription.entity';
import { DigitizedPrescriptionItem } from './entities/digitized-prescription-item.entity';
import { OrderPrescription } from './entities/order-prescription.entity';
import { Order } from '../orders/entities/order.entity';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PrescriptionsService {
  constructor(
    @InjectRepository(Prescription) private prescriptionRepository: Repository<Prescription>,
    @InjectRepository(PrescriptionRejectionReason) private rejectionReasonRepository: Repository<PrescriptionRejectionReason>,
    @InjectRepository(PrescriptionReview) private reviewRepository: Repository<PrescriptionReview>,
    @InjectRepository(DigitizedPrescription) private digitizedRepository: Repository<DigitizedPrescription>,
    @InjectRepository(DigitizedPrescriptionItem) private digitizedItemRepository: Repository<DigitizedPrescriptionItem>,
    @InjectRepository(OrderPrescription) private orderPrescriptionRepository: Repository<OrderPrescription>,
    @InjectRepository(Order) private orderRepository: Repository<Order>,
    private dataSource: DataSource,
    private notificationsService: NotificationsService,
  ) {}

  async upload(userId: string, imageUrl: string, doctorName?: string, patientName?: string) {
    const prescription = this.prescriptionRepository.create({
      user: { id: userId } as any,
      prescriptionImageUrl: imageUrl,
      doctorName,
      patientName,
      status: 'PENDING',
    });
    return this.prescriptionRepository.save(prescription);
  }

  async listPending() {
    return this.prescriptionRepository.find({
      where: { status: 'PENDING' },
      relations: ['user'],
      order: { uploadDate: 'ASC' },
    });
  }

  async getById(id: string) {
    const rx = await this.prescriptionRepository.findOne({
      where: { id },
      relations: ['user'],
    });
    if (!rx) throw new NotFoundException('Prescription not found');
    return rx;
  }

  async approve(
    prescriptionId: string,
    reviewerId: string,
    digitized: {
      doctorLicenseNumber?: string;
      patientAge?: number;
      prescribedDate?: string;
      durationDays?: number;
      items: { medicineId: string; dosageInstruction?: string; quantityPrescribed: number; refillsAllowed?: number }[];
    },
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const prescription = await queryRunner.manager.findOne(Prescription, {
        where: { id: prescriptionId },
        relations: ['user'],
      });
      if (!prescription) throw new NotFoundException('Prescription not found');

      prescription.status = 'APPROVED';
      prescription.reviewedBy = reviewerId;
      prescription.reviewedAt = new Date();
      await queryRunner.manager.save(Prescription, prescription);

      const digitizedRx = queryRunner.manager.create(DigitizedPrescription, {
        prescription,
        doctorLicenseNumber: digitized.doctorLicenseNumber,
        patientAge: digitized.patientAge,
        prescribedDate: digitized.prescribedDate ? new Date(digitized.prescribedDate) : null,
        durationDays: digitized.durationDays,
      });
      const savedDigitized = await queryRunner.manager.save(DigitizedPrescription, digitizedRx);

      for (const item of digitized.items) {
        const digitizedItem = queryRunner.manager.create(DigitizedPrescriptionItem, {
          digitizedPrescription: savedDigitized,
          medicine: { id: item.medicineId } as any,
          dosageInstruction: item.dosageInstruction,
          quantityPrescribed: item.quantityPrescribed,
          refillsAllowed: item.refillsAllowed ?? 0,
        });
        await queryRunner.manager.save(DigitizedPrescriptionItem, digitizedItem);
      }

      const review = queryRunner.manager.create(PrescriptionReview, {
        prescription,
        reviewer: { id: reviewerId } as any,
      });
      await queryRunner.manager.save(PrescriptionReview, review);

      // Update linked orders to approved prescription status
      const linkedOrders = await queryRunner.manager
        .createQueryBuilder(OrderPrescription, 'op')
        .where('op.prescription_id = :id', { id: prescriptionId })
        .getMany();

      for (const link of linkedOrders) {
        await queryRunner.manager.update(Order, link.orderId, {
          prescriptionStatus: 'APPROVED',
          orderStatus: 'CONFIRMED',
        });
      }

      await queryRunner.commitTransaction();

      await this.notificationsService.sendPush(
        prescription.user.id,
        'Prescription Approved',
        'Your prescription has been verified. Your order will be prepared shortly.',
      );

      return { status: 'APPROVED', digitizedPrescriptionId: savedDigitized.id };
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw e;
    } finally {
      await queryRunner.release();
    }
  }

  async reject(prescriptionId: string, reviewerId: string, rejectionReasonId: number, customNotes?: string) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const prescription = await queryRunner.manager.findOne(Prescription, {
        where: { id: prescriptionId },
        relations: ['user'],
      });
      if (!prescription) throw new NotFoundException('Prescription not found');

      const reason = await queryRunner.manager.findOne(PrescriptionRejectionReason, {
        where: { id: rejectionReasonId },
      });
      if (!reason) throw new BadRequestException('Invalid rejection reason');

      prescription.status = 'REJECTED';
      prescription.reviewedBy = reviewerId;
      prescription.reviewedAt = new Date();
      await queryRunner.manager.save(Prescription, prescription);

      const review = queryRunner.manager.create(PrescriptionReview, {
        prescription,
        reviewer: { id: reviewerId } as any,
        rejectionReason: reason,
        customNotes,
      });
      await queryRunner.manager.save(PrescriptionReview, review);

      const linkedOrders = await queryRunner.manager
        .createQueryBuilder(OrderPrescription, 'op')
        .where('op.prescription_id = :id', { id: prescriptionId })
        .getMany();

      for (const link of linkedOrders) {
        await queryRunner.manager.update(Order, link.orderId, {
          prescriptionStatus: 'REJECTED',
          orderStatus: 'CANCELLED',
          cancellationReason: reason.reasonText,
        });
      }

      await queryRunner.commitTransaction();

      const userId = prescription.user?.id;
      if (userId) {
        await this.notificationsService.sendPush(
          userId,
          'Prescription Rejected',
          reason.reasonText,
        );
      }

      return { status: 'REJECTED', reason: reason.reasonText };
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw e;
    } finally {
      await queryRunner.release();
    }
  }

  async getRejectionReasons() {
    return this.rejectionReasonRepository.find();
  }

  async linkToOrder(orderId: string, prescriptionId: string) {
    const link = this.orderPrescriptionRepository.create({
      orderId,
      prescriptionId,
    });
    return this.orderPrescriptionRepository.save(link);
  }
}
