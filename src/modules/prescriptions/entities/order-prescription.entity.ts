import { Entity, ManyToOne, JoinColumn, PrimaryColumn } from 'typeorm';
import { Order } from '../../orders/entities/order.entity';
import { Prescription } from './prescription.entity';

@Entity('order_prescriptions')
export class OrderPrescription {
  @PrimaryColumn({ name: 'order_id' })
  orderId: string;

  @PrimaryColumn({ name: 'prescription_id' })
  prescriptionId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @ManyToOne(() => Prescription, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prescription_id' })
  prescription: Prescription;
}
