import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { DeliveryAgent } from './delivery-agent.entity';

@Entity('delivery_payouts')
export class DeliveryPayout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => DeliveryAgent, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'delivery_agent_id' })
  deliveryAgent: DeliveryAgent;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({ default: 'PENDING' })
  status: string;

  @Column({ name: 'paid_at', type: 'timestamp with time zone', nullable: true })
  paidAt: Date;

  @Column({ name: 'transaction_reference', nullable: true })
  transactionReference: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
