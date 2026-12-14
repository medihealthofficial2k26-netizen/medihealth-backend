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

@Entity('ambulance_providers')
export class AmbulanceProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'owner_name', type: 'varchar', length: 120 })
  ownerName: string;

  @Column({ type: 'varchar', length: 30 })
  phone: string;

  @Column({ name: 'license_number', type: 'varchar', length: 100, unique: true })
  licenseNumber: string;

  @Column({ name: 'vehicle_number', type: 'varchar', length: 50, nullable: true })
  vehicleNumber: string;

  @Column({ name: 'vehicle_type', type: 'varchar', length: 30, default: 'OXYGEN' })
  vehicleType: 'BLS' | 'ALS' | 'ICU' | 'OXYGEN';

  @Column({ type: 'text', nullable: true })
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
