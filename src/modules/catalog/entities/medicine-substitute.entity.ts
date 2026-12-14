import { Entity, Column, CreateDateColumn, ManyToOne, JoinColumn, PrimaryColumn } from 'typeorm';
import { Medicine } from './medicine.entity';

@Entity('medicine_substitutes')
export class MedicineSubstitute {
  @PrimaryColumn({ name: 'medicine_id' })
  medicineId: string;

  @PrimaryColumn({ name: 'substitute_id' })
  substituteId: string;

  @ManyToOne(() => Medicine, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicine_id' })
  medicine: Medicine;

  @ManyToOne(() => Medicine, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'substitute_id' })
  substitute: Medicine;

  @Column({ name: 'similarity_score', type: 'decimal', precision: 3, scale: 2 })
  similarityScore: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
