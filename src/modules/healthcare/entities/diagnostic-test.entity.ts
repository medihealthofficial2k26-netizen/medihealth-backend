import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DiagnosticCenter } from './diagnostic-center.entity';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

@Entity('diagnostic_tests')
export class DiagnosticTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => DiagnosticCenter, (center) => center.tests, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'center_id' })
  center: DiagnosticCenter;

  @Column({ name: 'test_name', type: 'varchar', length: 180 })
  testName: string;

  @Column({ type: 'varchar', length: 60, default: 'RADIOLOGY' })
  category: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'original_rate',
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  originalRate: number;

  @Column({ name: 'discount_percent', type: 'int', default: 20 })
  discountPercent: number;

  @Column({
    name: 'discounted_rate',
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  discountedRate: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
