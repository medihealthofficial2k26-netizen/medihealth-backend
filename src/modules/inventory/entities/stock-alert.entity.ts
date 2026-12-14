import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Store } from '../../catalog/entities/store.entity';
import { Medicine } from '../../catalog/entities/medicine.entity';

@Entity('stock_alerts')
export class StockAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @ManyToOne(() => Medicine, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicine_id' })
  medicine: Medicine;

  @Column({ name: 'threshold_qty', default: 5 })
  thresholdQty: number;

  @Column({ name: 'current_qty' })
  currentQty: number;

  @Column({ name: 'is_dismissed', default: false })
  isDismissed: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
