import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { PathologyLab } from './pathology-lab.entity';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

@Entity('lab_test_rates')
export class LabTestRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => PathologyLab, (lab) => lab.testRates, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lab_id' })
  lab: PathologyLab;

  @Column({ name: 'test_code', type: 'varchar', length: 60, nullable: true })
  testCode: string;

  @Column({ name: 'test_name', type: 'varchar', length: 180 })
  testName: string;

  @Column({
    name: 'original_rate',
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  originalRate: number;

  @Column({ name: 'discount_percent', type: 'int', default: 35 })
  discountPercent: number;

  @Column({
    name: 'discounted_rate',
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  discountedRate: number;

  @Column({ name: 'sample_type', type: 'varchar', length: 60, default: 'Blood' })
  sampleType: string;

  @Column({ name: 'tat_hours', type: 'int', default: 24 })
  tatHours: number;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
