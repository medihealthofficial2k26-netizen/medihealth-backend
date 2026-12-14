import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { HealthPackage } from './health-package.entity';

@Entity('health_package_bookings')
export class HealthPackageBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => HealthPackage, (pkg) => pkg.bookings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'package_id' })
  healthPackage: HealthPackage;

  @Column({ length: 100 })
  patientName: string;

  @Column({ length: 20 })
  patientPhone: string;

  @Column({ type: 'int', nullable: true })
  patientAge: number;

  @Column({ length: 10, nullable: true })
  patientGender: string;

  @Column({ type: 'text' })
  collectionAddress: string;

  @Column({ type: 'date' })
  collectionDate: string;

  @Column({ length: 30 })
  collectionTimeSlot: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  totalAmount: number;

  @Column({ length: 20, default: 'PENDING' })
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';

  @Column({ length: 30, default: 'BOOKED' })
  bookingStatus: 'BOOKED' | 'SAMPLE_COLLECTED' | 'REPORT_READY' | 'COMPLETED' | 'CANCELLED';

  @Column({ type: 'text', nullable: true })
  reportUrl: string;

  @Column({ length: 100, nullable: true })
  phlebotomistName: string;

  @Column({ length: 20, nullable: true })
  phlebotomistPhone: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
