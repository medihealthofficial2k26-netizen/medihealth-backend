import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Prescription } from './prescription.entity';
import { User } from '../../auth/entities/user.entity';
import { PrescriptionRejectionReason } from './prescription-rejection-reason.entity';

@Entity('prescription_reviews')
export class PrescriptionReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Prescription, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prescription_id' })
  prescription: Prescription;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @ManyToOne(() => PrescriptionRejectionReason, { nullable: true })
  @JoinColumn({ name: 'rejection_reason_id' })
  rejectionReason: PrescriptionRejectionReason;

  @Column({ name: 'custom_notes', type: 'text', nullable: true })
  customNotes: string;

  @CreateDateColumn({ name: 'reviewed_at' })
  reviewedAt: Date;
}
