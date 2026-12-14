import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Payment } from './payment.entity';
import { Store } from '../../catalog/entities/store.entity';

@Entity('payment_splits')
export class PaymentSplit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Payment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'payment_id' })
  payment: Payment;

  @ManyToOne(() => Store, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'store_amount', type: 'decimal', precision: 10, scale: 2 })
  storeAmount: number;

  @Column({ name: 'platform_commission', type: 'decimal', precision: 10, scale: 2 })
  platformCommission: number;

  @Column({ name: 'split_reference_id', nullable: true })
  splitReferenceId: string; // Gateway Route split transaction identifier

  @Column({ default: 'PENDING' })
  status: string; // PENDING, SETTLED, REVERSED

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
