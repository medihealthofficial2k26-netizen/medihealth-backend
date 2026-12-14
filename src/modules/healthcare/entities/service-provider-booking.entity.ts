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
import { ServiceProvider, CareProviderType } from './service-provider.entity';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

@Entity('service_provider_bookings')
export class ServiceProviderBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceProvider, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'provider_id' })
  provider: ServiceProvider;

  @Column({ name: 'provider_type', type: 'varchar', length: 30 })
  providerType: CareProviderType;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'patient_name', type: 'varchar', length: 120 })
  patientName: string;

  @Column({ name: 'patient_phone', type: 'varchar', length: 30 })
  patientPhone: string;

  @Column({ name: 'patient_address', type: 'text' })
  patientAddress: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  longitude: number;

  @Column({ name: 'service_date', type: 'date' })
  serviceDate: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({
    name: 'quoted_fee',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  quotedFee: number;

  @Column({
    name: 'advance_paid',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  advancePaid: number;

  @Column({ name: 'payment_status', type: 'varchar', length: 20, default: 'PENDING' })
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';

  @Column({ name: 'booking_status', type: 'varchar', length: 30, default: 'NOTIFIED' })
  bookingStatus: 'REQUESTED' | 'NOTIFIED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
