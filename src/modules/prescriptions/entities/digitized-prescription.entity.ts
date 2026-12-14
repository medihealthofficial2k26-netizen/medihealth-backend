import { Entity, PrimaryGeneratedColumn, Column, OneToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Prescription } from './prescription.entity';

@Entity('digitized_prescriptions')
export class DigitizedPrescription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => Prescription, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prescription_id' })
  prescription: Prescription;

  @Column({ name: 'doctor_license_number', nullable: true })
  doctorLicenseNumber: string;

  @Column({ name: 'patient_age', nullable: true })
  patientAge: number;

  @Column({ name: 'prescribed_date', type: 'date', nullable: true })
  prescribedDate: Date;

  @Column({ name: 'duration_days', nullable: true })
  durationDays: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
