import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { Store } from '../../catalog/entities/store.entity';

@Entity('marg_sync_configs')
export class MargSyncConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'marg_client_id', unique: true })
  margClientId: string;

  @Column({ name: 'auth_token_hash' })
  authTokenHash: string;

  @Column({ name: 'sync_interval_mins', default: 15 })
  syncIntervalMins: number;

  @Column({ name: 'last_sync_time', type: 'timestamp with time zone', nullable: true })
  lastSyncTime: Date;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
