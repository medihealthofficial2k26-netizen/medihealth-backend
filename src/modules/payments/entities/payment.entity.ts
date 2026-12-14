import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToOne, JoinColumn, ManyToOne } from 'typeorm';
import { Order } from '../../orders/entities/order.entity';
import { PaymentGateway } from './payment-gateway.entity';

@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => Order, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @ManyToOne(() => PaymentGateway, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'gateway_id' })
  gateway: PaymentGateway;

  @Column({ name: 'gateway_payment_id', nullable: true })
  gatewayPaymentId: string;

  @Column({ name: 'payment_method' })
  paymentMethod: string; // CARD, UPI, WALLET, COD

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({ default: 'PENDING' })
  status: string; // PENDING, SUCCESS, FAILED, REFUNDED

  @Column({ name: 'gateway_response', type: 'jsonb', nullable: true })
  gatewayResponse: any;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
