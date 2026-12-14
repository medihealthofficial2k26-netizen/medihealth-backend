import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';

@Entity('unavailable_medicine_requests')
export class UnavailableMedicineRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'medicine_name', type: 'varchar', length: 255 })
  medicineName: string;

  @Column({ name: 'quantity', type: 'int', default: 1 })
  quantity: number;

  @Column({ name: 'patient_name', type: 'varchar', length: 120, nullable: true })
  patientName: string;

  @Column({ name: 'patient_phone', type: 'varchar', length: 30, nullable: true })
  patientPhone: string;

  @Column({ name: 'prescription_image_url', type: 'text', nullable: true })
  prescriptionImageUrl: string;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  longitude: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'varchar', length: 30, default: 'PENDING_ADMIN' })
  status: string; // PENDING_ADMIN, SOURCED, FORWARDED, COMPLETED, CANCELLED

  @Column({ name: 'assigned_store_id', type: 'uuid', nullable: true })
  assignedStoreId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
