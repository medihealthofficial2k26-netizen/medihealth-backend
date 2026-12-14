import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

export interface LabQuoteItem {
  labId: string;
  labName: string;
  city: string;
  softwareName: string;
  originalTotal: number;
  discountPercent: number;
  discountedTotal: number;
  testsMatched: {
    testName: string;
    originalRate: number;
    discountPercent: number;
    discountedRate: number;
  }[];
  estimatedReportHours: number;
}

@Entity('blood_test_requests')
export class BloodTestRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'patient_name', type: 'varchar', length: 120 })
  patientName: string;

  @Column({ name: 'patient_phone', type: 'varchar', length: 30 })
  patientPhone: string;

  @Column({ name: 'patient_age', type: 'int', nullable: true })
  patientAge: number;

  @Column({ name: 'collection_address', type: 'text' })
  collectionAddress: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  longitude: number;

  @Column({ name: 'prescription_image_url', type: 'text', nullable: true })
  prescriptionImageUrl: string;

  @Column({ name: 'requested_tests', type: 'jsonb', default: () => `'[]'` })
  requestedTests: string[];

  @Column({ name: 'quotes_json', type: 'jsonb', default: () => `'[]'` })
  quotesJson: LabQuoteItem[];

  @Column({ name: 'selected_lab_id', type: 'uuid', nullable: true })
  selectedLabId: string;

  @Column({ name: 'selected_lab_name', type: 'varchar', length: 150, nullable: true })
  selectedLabName: string;

  @Column({
    name: 'total_original_amount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  totalOriginalAmount: number;

  @Column({
    name: 'total_discounted_amount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  totalDiscountedAmount: number;

  @Column({ name: 'payment_status', type: 'varchar', length: 20, default: 'PENDING' })
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';

  @Column({ type: 'varchar', length: 40, default: 'QUOTES_READY' })
  status: 'PROCESSING' | 'QUOTES_READY' | 'BOOKED' | 'COLLECTOR_DISPATCHED' | 'COMPLETED' | 'CANCELLED';

  @Column({ name: 'collection_date', type: 'date', nullable: true })
  collectionDate: string;

  @Column({ name: 'collection_time_slot', type: 'varchar', length: 50, nullable: true })
  collectionTimeSlot: string;

  @Column({ name: 'collector_name', type: 'varchar', length: 120, nullable: true })
  collectorName: string;

  @Column({ name: 'collector_phone', type: 'varchar', length: 30, nullable: true })
  collectorPhone: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
