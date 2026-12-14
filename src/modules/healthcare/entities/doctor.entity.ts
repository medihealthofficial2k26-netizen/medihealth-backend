import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { DoctorAppointment } from './doctor-appointment.entity';

// Column transformer for converting string decimal values from Postgres to JS float numbers
const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

@Entity('doctors')
export class Doctor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  specialty: string;

  @Column({ type: 'varchar', length: 100 })
  qualification: string;

  @Column({ name: 'experience_years', type: 'int', default: 5 })
  experienceYears: number;

  @Column({
    type: 'decimal',
    precision: 3,
    scale: 1,
    default: 4.8,
    transformer: numericTransformer,
  })
  rating: number;

  @Column({ name: 'review_count', type: 'int', default: 120 })
  reviewCount: number;

  @Column({
    name: 'consultation_fee',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 500.0,
    transformer: numericTransformer,
  })
  consultationFee: number;

  @Column({
    name: 'video_fee',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 400.0,
    transformer: numericTransformer,
  })
  videoFee: number;

  @Column({ name: 'chamber_address', type: 'text', nullable: true })
  chamberAddress: string;

  @Column({ name: 'hospital_affiliation', type: 'varchar', length: 150, nullable: true })
  hospitalAffiliation: string;

  @Column({ name: 'affiliated_hospitals', type: 'jsonb', default: () => `'[]'`, nullable: true })
  affiliatedHospitals: string[];

  @Column({ name: 'practice_locations', type: 'jsonb', default: () => `'[]'`, nullable: true })
  practiceLocations: {
    name?: string;
    city?: string;
    district?: string;
    address?: string;
    latitude?: number;
    longitude?: number;
  }[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  district: string;

  @Column({ type: 'varchar', length: 80, default: 'West Bengal' })
  state: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  longitude: number;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: true })
  passwordHash: string;

  @Column({ name: 'certificate_url', type: 'text', nullable: true })
  certificateUrl: string;

  @Column({ name: 'approval_status', type: 'varchar', length: 20, default: 'APPROVED' })
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ type: 'text', nullable: true })
  about: string;

  @Column({
    name: 'available_days',
    type: 'jsonb',
    default: () => `'["Monday", "Wednesday", "Friday", "Saturday"]'`,
    nullable: true,
  })
  availableDays: string[];

  @Column({
    name: 'available_slots',
    type: 'jsonb',
    default: () => `'["10:00 AM", "11:30 AM", "04:00 PM", "06:30 PM"]'`,
    nullable: true,
  })
  availableSlots: string[];

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string;

  @Column({ name: 'is_verified', type: 'boolean', default: true })
  isVerified: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => DoctorAppointment, (appointment) => appointment.doctor)
  appointments: DoctorAppointment[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
