import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Store } from '../../catalog/entities/store.entity';

@Entity('marg_sync_logs')
export class MargSyncLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'sync_type' })
  syncType: string;

  @Column()
  status: string;

  @Column({ name: 'records_synced', default: 0 })
  recordsSynced: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'started_at', type: 'timestamp with time zone' })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp with time zone' })
  completedAt: Date;
}
