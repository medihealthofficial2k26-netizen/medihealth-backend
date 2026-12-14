import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { User } from '../../auth/entities/user.entity';

@Entity('prescriptions')
export class Prescription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'prescription_image_url' })
  prescriptionImageUrl: string;

  @Column({ name: 'doctor_name', nullable: true })
  doctorName: string;

  @Column({ name: 'patient_name', nullable: true })
  patientName: string;

  @Column({ default: 'PENDING' })
  status: string; // PENDING, APPROVED, REJECTED, EXPIRED

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', type: 'timestamp with time zone', nullable: true })
  reviewedAt: Date;

  @CreateDateColumn({ name: 'upload_date' })
  uploadDate: Date;
}
