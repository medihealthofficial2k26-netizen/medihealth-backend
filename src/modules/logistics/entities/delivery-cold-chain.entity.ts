import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Delivery } from './delivery.entity';

@Entity('delivery_cold_chain_logs')
export class DeliveryColdChainLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Delivery, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'delivery_id' })
  delivery: Delivery;

  @Column({ name: 'check_type' })
  checkType: string; // STORE_DISPATCH, CUSTOMER_HANDOFF

  @Column({ name: 'temperature_celsius', type: 'decimal', precision: 4, scale: 2 })
  temperatureCelsius: number;

  @CreateDateColumn({ name: 'logged_at' })
  loggedAt: Date;
}
