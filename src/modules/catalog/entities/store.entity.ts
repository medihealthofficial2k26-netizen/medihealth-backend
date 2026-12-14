import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('stores')
export class Store {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ name: 'license_number', unique: true })
  licenseNumber: string;

  @Column({ name: 'owner_name' })
  ownerName: string;

  @Column({ unique: true })
  email: string;

  @Column({ unique: true })
  phone: string;

  @Column({ type: 'text' })
  address: string;

  @Column()
  city: string;

  @Column()
  state: string;

  @Column({ name: 'pin_code' })
  pinCode: string;

  @Column({ type: 'decimal', precision: 9, scale: 6 })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6 })
  longitude: number;

  // PostGIS Spatial coordinates geometry column
  @Column({
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
  })
  geolocation: any;

  @Column({ type: 'decimal', precision: 2, scale: 1, default: 0.0 })
  rating: number;

  @Column({ name: 'commission_percentage', type: 'decimal', precision: 5, scale: 2, default: 10.00 })
  commissionPercentage: number;

  @Column({ name: 'software_type', type: 'varchar', length: 50, default: 'MARG' })
  softwareType: string;

  @Column({ name: 'api_key', type: 'varchar', length: 120, nullable: true })
  apiKey: string;

  @Column({ name: 'gst_number', type: 'varchar', length: 40, nullable: true })
  gstNumber: string;

  @Column({ name: 'district', type: 'varchar', length: 100, nullable: true })
  district: string;

  @Column({ name: 'owner_user_id', type: 'uuid', nullable: true })
  ownerUserId: string | null;

  @Column({ default: 'PENDING' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
