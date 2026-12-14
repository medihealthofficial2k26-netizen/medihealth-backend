import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { HealthPackageBooking } from './health-package-booking.entity';

@Entity('health_packages')
export class HealthPackage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 150 })
  title: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ length: 50 })
  category: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  originalPrice: number;

  @Column({ type: 'int', default: 0 })
  discountPercentage: number;

  @Column({ type: 'int', default: 10 })
  parametersCount: number;

  @Column({ type: 'boolean', default: false })
  fastingRequired: boolean;

  @Column({ type: 'int', default: 0 })
  fastingHours: number;

  @Column({ type: 'int', default: 24 })
  reportHours: number;

  @Column({ length: 50, default: 'Blood & Urine' })
  sampleType: string;

  @Column({ length: 50, nullable: true })
  tag: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  parametersList: string[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => HealthPackageBooking, (booking) => booking.healthPackage)
  bookings: HealthPackageBooking[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
