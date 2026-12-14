import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { LabTestRate } from './lab-test-rate.entity';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

@Entity('pathology_labs')
export class PathologyLab {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ name: 'license_number', type: 'varchar', length: 100, unique: true })
  licenseNumber: string;

  @Column({ type: 'varchar', length: 30 })
  phone: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  email: string;

  @Column({ type: 'text' })
  address: string;

  @Column({ type: 'varchar', length: 100, default: 'Kolkata' })
  city: string;

  @Column({ type: 'varchar', length: 80, default: 'West Bengal' })
  state: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  longitude: number;

  @Column({ name: 'software_name', type: 'varchar', length: 80, default: 'LAB_SOFTWARE_API' })
  softwareName: string;

  @Column({ name: 'api_key', type: 'varchar', length: 120, nullable: true })
  apiKey: string;

  @Column({ name: 'discount_min_percent', type: 'int', default: 30 })
  discountMinPercent: number;

  @Column({ name: 'discount_max_percent', type: 'int', default: 40 })
  discountMaxPercent: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => LabTestRate, (rate) => rate.lab)
  testRates: LabTestRate[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
