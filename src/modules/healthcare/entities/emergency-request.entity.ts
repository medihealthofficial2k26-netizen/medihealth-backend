import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '../../auth/entities/user.entity';

@Entity('emergency_requests')
export class EmergencyRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 30 })
  requestType: 'AMBULANCE' | 'EMERGENCY_MEDICINE';

  @Column({ length: 20 })
  contactPhone: string;

  @Column({ length: 100, nullable: true })
  patientName: string;

  @Column({ type: 'text' })
  locationAddress: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  longitude: number;

  @Column({ type: 'text', nullable: true })
  conditionNotes: string;

  @Column({ length: 30, default: 'DISPATCHED' })
  status: 'RECEIVED' | 'DISPATCHED' | 'ARRIVED' | 'COMPLETED' | 'CANCELLED';

  @Column({ length: 50, nullable: true })
  ambulanceNumber: string;

  @Column({ length: 20, nullable: true })
  driverPhone: string;

  @Column({ length: 100, nullable: true })
  driverName: string;

  @Column({ name: 'assigned_provider_id', type: 'uuid', nullable: true })
  assignedProviderId: string;

  @Column({ name: 'notified_provider_ids', type: 'jsonb', default: () => `'[]'`, nullable: true })
  notifiedProviderIds: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
