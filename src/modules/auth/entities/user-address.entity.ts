import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EncryptionTransformer } from '../../../common/transformers/encryption.transformer';
import { User } from './user.entity';

@Entity('user_addresses')
export class UserAddress {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ default: 'Home' })
  label: string;

  @Column({ name: 'address_line1', type: 'bytea', transformer: new EncryptionTransformer() })
  addressLine1: string;

  @Column({ name: 'address_line2', type: 'bytea', nullable: true, transformer: new EncryptionTransformer() })
  addressLine2: string;

  @Column({ nullable: true })
  landmark: string;

  @Column()
  city: string;

  @Column()
  state: string;

  @Column({ name: 'pin_code' })
  pinCode: string;

  @Column({ default: 'India' })
  country: string;

  @Column({ type: 'decimal', precision: 9, scale: 6 })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6 })
  longitude: number;

  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326, nullable: true })
  geolocation: any;

  @Column({ name: 'is_default', default: false })
  isDefault: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
