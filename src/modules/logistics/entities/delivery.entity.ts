import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToOne, JoinColumn, ManyToOne } from 'typeorm';
import { Order } from '../../orders/entities/order.entity';
import { DeliveryAgent } from './delivery-agent.entity';

@Entity('deliveries')
export class Delivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => Order, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @ManyToOne(() => DeliveryAgent, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'delivery_agent_id' })
  deliveryAgent: DeliveryAgent;

  @Column({ name: 'pickup_time', type: 'timestamp with time zone', nullable: true })
  pickupTime: Date;

  @Column({ name: 'delivery_time', type: 'timestamp with time zone', nullable: true })
  deliveryTime: Date;

  @Column({ name: 'estimated_distance_km', type: 'decimal', precision: 5, scale: 2, nullable: true })
  estimatedDistanceKm: number;

  @Column({ name: 'actual_distance_km', type: 'decimal', precision: 5, scale: 2, nullable: true })
  actualDistanceKm: number;

  @Column({ name: 'delivery_fee_earned', type: 'decimal', precision: 10, scale: 2, default: 0.00 })
  deliveryFeeEarned: number;

  @Column({ default: 'ASSIGNED' })
  status: string; // ASSIGNED, EN_ROUTE_TO_STORE, ARRIVED_AT_STORE, EN_ROUTE_TO_CUSTOMER, DELIVERED, CANCELLED, FAILED

  @Column({ name: 'failed_reason', type: 'text', nullable: true })
  failedReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
