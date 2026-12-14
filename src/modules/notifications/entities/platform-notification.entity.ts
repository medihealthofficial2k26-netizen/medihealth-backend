import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export type NotificationRecipientType =
  | 'ADMIN'
  | 'PHARMACY'
  | 'DELIVERY'
  | 'DOCTOR'
  | 'AMBULANCE_PROVIDER'
  | 'LAB'
  | 'DIAGNOSTIC_CENTER'
  | 'PHYSIOTHERAPIST'
  | 'NURSE'
  | 'PHARMACIST'
  | 'PATIENT';

@Entity('platform_notifications')
export class PlatformNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'recipient_type', type: 'varchar', length: 40 })
  recipientType: NotificationRecipientType;

  @Column({ name: 'recipient_id', type: 'uuid', nullable: true })
  recipientId: string | null;

  @Column({ type: 'varchar', length: 60 })
  category: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ name: 'reference_id', type: 'uuid', nullable: true })
  referenceId: string | null;

  @Column({ name: 'metadata_json', type: 'jsonb', nullable: true })
  metadataJson: any;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
