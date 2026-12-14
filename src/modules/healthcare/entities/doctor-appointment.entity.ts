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
import { Doctor } from './doctor.entity';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

@Entity('doctor_appointments')
export class DoctorAppointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Doctor, (doctor) => doctor.appointments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'doctor_id' })
  doctor: Doctor;

  @Column({ name: 'patient_name', type: 'varchar', length: 100 })
  patientName: string;

  @Column({ name: 'patient_phone', type: 'varchar', length: 20 })
  patientPhone: string;

  @Column({ name: 'patient_age', type: 'int', nullable: true })
  patientAge: number;

  @Column({ name: 'patient_gender', type: 'varchar', length: 10, nullable: true })
  patientGender: string;

  @Column({ name: 'appointment_type', type: 'varchar', length: 20, default: 'CHAMBER' })
  appointmentType: 'CHAMBER' | 'VIDEO';

  @Column({ name: 'appointment_date', type: 'date' })
  appointmentDate: string;

  @Column({ name: 'appointment_time', type: 'varchar', length: 30 })
  appointmentTime: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 100,
    transformer: numericTransformer,
  })
  fee: number;

  @Column({
    name: 'booking_fee',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 100,
    transformer: numericTransformer,
  })
  bookingFee: number;

  @Column({ name: 'payment_status', type: 'varchar', length: 20, default: 'PENDING' })
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';

  @Column({ type: 'varchar', length: 40, default: 'PENDING_ADMIN_CONFIRMATION' })
  status: 'PENDING_ADMIN_CONFIRMATION' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

  @Column({ name: 'confirmed_chamber', type: 'text', nullable: true })
  confirmedChamber: string;

  @Column({ name: 'confirmed_hours', type: 'varchar', length: 100, nullable: true })
  confirmedHours: string;

  @Column({ name: 'serial_number', type: 'varchar', length: 40, nullable: true })
  serialNumber: string;

  @Column({ name: 'admin_notes', type: 'text', nullable: true })
  adminNotes: string;

  @Column({ name: 'confirmed_at', type: 'timestamp with time zone', nullable: true })
  confirmedAt: Date;

  @Column({ name: 'video_meeting_link', type: 'text', nullable: true })
  videoMeetingLink: string;

  @Column({ name: 'prescription_notes', type: 'text', nullable: true })
  prescriptionNotes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
