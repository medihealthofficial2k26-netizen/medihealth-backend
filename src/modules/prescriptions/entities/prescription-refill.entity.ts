import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { DigitizedPrescriptionItem } from './digitized-prescription-item.entity';
import { Order } from '../../orders/entities/order.entity';

@Entity('prescription_refills')
export class PrescriptionRefill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => DigitizedPrescriptionItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'digitized_prescription_item_id' })
  digitizedPrescriptionItem: DigitizedPrescriptionItem;

  @ManyToOne(() => Order, { nullable: true })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ name: 'refilled_qty' })
  refilledQty: number;

  @CreateDateColumn({ name: 'refilled_at' })
  refilledAt: Date;
}
