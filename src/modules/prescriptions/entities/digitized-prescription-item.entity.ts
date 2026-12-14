import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { DigitizedPrescription } from './digitized-prescription.entity';
import { Medicine } from '../../catalog/entities/medicine.entity';

@Entity('digitized_prescription_items')
export class DigitizedPrescriptionItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => DigitizedPrescription, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'digitized_prescription_id' })
  digitizedPrescription: DigitizedPrescription;

  @ManyToOne(() => Medicine, { nullable: true })
  @JoinColumn({ name: 'medicine_id' })
  medicine: Medicine;

  @Column({ name: 'dosage_instruction', nullable: true })
  dosageInstruction: string;

  @Column({ name: 'quantity_prescribed' })
  quantityPrescribed: number;

  @Column({ name: 'refills_allowed', default: 0 })
  refillsAllowed: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
