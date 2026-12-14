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
import { DiagnosticCenter } from './diagnostic-center.entity';
import { DiagnosticTest } from './diagnostic-test.entity';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

@Entity('diagnostic_bookings')
export class DiagnosticBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => DiagnosticCenter, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'center_id' })
  center: DiagnosticCenter;

  @ManyToOne(() => DiagnosticTest, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'test_id' })
  test: DiagnosticTest;

  @Column({ name: 'patient_name', type: 'varchar', length: 120 })
  patientName: string;

  @Column({ name: 'patient_phone', type: 'varchar', length: 30 })
  patientPhone: string;

  @Column({ name: 'booking_date', type: 'date' })
  bookingDate: string;

  @Column({ name: 'time_slot', type: 'varchar', length: 50, default: '10:00 AM - 12:00 PM' })
  timeSlot: string;

  @Column({
    name: 'original_amount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  originalAmount: number;

  @Column({ name: 'discount_percent', type: 'int', default: 20 })
  discountPercent: number;

  @Column({
    name: 'final_amount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  finalAmount: number;

  @Column({ name: 'payment_status', type: 'varchar', length: 20, default: 'PENDING' })
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';

  @Column({ name: 'booking_status', type: 'varchar', length: 30, default: 'BOOKED' })
  bookingStatus: 'BOOKED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
