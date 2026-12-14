import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, OneToMany } from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Store } from '../../catalog/entities/store.entity';
import { OrderItem } from './order-item.entity';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'order_number', unique: true })
  orderNumber: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Store, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'patient_name', type: 'varchar', length: 120, nullable: true })
  patientName: string;

  @Column({ name: 'patient_phone', type: 'varchar', length: 30, nullable: true })
  patientPhone: string;

  @Column({ name: 'prescription_id', type: 'uuid', nullable: true })
  prescriptionId: string;

  @Column({ name: 'prescription_image_url', type: 'text', nullable: true })
  prescriptionImageUrl: string;

  @Column({ name: 'forwarded_at', type: 'timestamp with time zone', nullable: true })
  forwardedAt: Date;

  @Column({ name: 'forwarded_by_admin_id', type: 'uuid', nullable: true })
  forwardedByAdminId: string;

  @Column({ name: 'invoice_number', type: 'varchar', length: 80, nullable: true })
  invoiceNumber: string;

  @Column({ name: 'invoice_generated_at', type: 'timestamp with time zone', nullable: true })
  invoiceGeneratedAt: Date;

  @Column({ name: 'invoice_data_json', type: 'jsonb', nullable: true })
  invoiceDataJson: any;

  @Column({ name: 'address_json', type: 'jsonb' })
  addressJson: any;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  subtotal: number;

  @Column({ name: 'discount_amount', type: 'decimal', precision: 10, scale: 2, default: 0.00 })
  discountAmount: number;

  @Column({ name: 'delivery_fee', type: 'decimal', precision: 10, scale: 2 })
  deliveryFee: number;

  @Column({ name: 'tax_amount', type: 'decimal', precision: 10, scale: 2, default: 0.00 })
  taxAmount: number;

  @Column({ name: 'total_amount', type: 'decimal', precision: 10, scale: 2 })
  totalAmount: number;

  @Column({ name: 'payment_status', default: 'PENDING' })
  paymentStatus: string;

  @Column({ name: 'order_status', default: 'PLACED' })
  orderStatus: string; // PLACED, CONFIRMED, PREPARING, READY, OUT_FOR_DELIVERY, DELIVERED, CANCELLED

  @Column({ name: 'prescription_status', default: 'NOT_REQUIRED' })
  prescriptionStatus: string; // NOT_REQUIRED, PENDING_REVIEW, APPROVED, REJECTED

  @Column({ name: 'delivery_agent_id', type: 'uuid', nullable: true })
  deliveryAgentId: string;

  @Column({ name: 'est_delivery_time', type: 'timestamp with time zone', nullable: true })
  estDeliveryTime: Date;

  @Column({ name: 'actual_delivery_time', type: 'timestamp with time zone', nullable: true })
  actualDeliveryTime: Date;

  @Column({ name: 'cancellation_reason', type: 'text', nullable: true })
  cancellationReason: string;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: true })
  items: OrderItem[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
