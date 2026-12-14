import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Store } from '../../catalog/entities/store.entity';
import { StoreSettlement } from '../../stores/entities/store-settlement.entity';

@Entity('store_payouts')
export class StorePayout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Store, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @ManyToOne(() => StoreSettlement, { nullable: true })
  @JoinColumn({ name: 'settlement_account_id' })
  settlementAccount: StoreSettlement;

  @Column({ default: 'PENDING' })
  status: string;

  @Column({ name: 'processed_at', type: 'timestamp with time zone', nullable: true })
  processedAt: Date;

  @Column({ name: 'bank_reference_number', nullable: true })
  bankReferenceNumber: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
