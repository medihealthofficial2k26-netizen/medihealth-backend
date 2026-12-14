import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('prescription_rejection_reasons')
export class PrescriptionRejectionReason {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'reason_code', unique: true })
  reasonCode: string;

  @Column({ name: 'reason_text', type: 'text' })
  reasonText: string;
}
