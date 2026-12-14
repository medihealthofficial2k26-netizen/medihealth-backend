import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

const numericTransformer = {
  to: (value?: number): number | undefined => value,
  from: (value?: string | number): number => (value !== null && value !== undefined ? Number(value) : 0),
};

export type CareProviderType = 'PHYSIOTHERAPIST' | 'NURSE' | 'PHARMACIST';

@Entity('service_providers')
export class ServiceProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'provider_type', type: 'varchar', length: 30 })
  providerType: CareProviderType;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  phone: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  email: string;

  @Column({ type: 'varchar', length: 200 })
  qualifications: string;

  @Column({ name: 'license_number', type: 'varchar', length: 100, nullable: true })
  licenseNumber: string;

  @Column({
    name: 'fee_amount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  feeAmount: number;

  @Column({ name: 'fee_period', type: 'varchar', length: 30, default: 'PER_VISIT' })
  feePeriod: 'PER_VISIT' | 'PER_DAY' | 'PER_YEAR';

  @Column({
    name: 'advance_min',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  advanceMin: number;

  @Column({
    name: 'advance_max',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  advanceMax: number;

  @Column({ name: 'photo_url', type: 'text', nullable: true })
  photoUrl: string;

  @Column({ type: 'text' })
  address: string;

  @Column({ type: 'varchar', length: 100, default: 'Kolkata' })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  district: string;

  @Column({ type: 'varchar', length: 80, default: 'West Bengal' })
  state: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true, transformer: numericTransformer })
  longitude: number;

  @Column({ name: 'is_available', type: 'boolean', default: true })
  isAvailable: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
