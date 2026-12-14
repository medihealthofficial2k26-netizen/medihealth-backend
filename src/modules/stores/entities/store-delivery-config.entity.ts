import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToOne, JoinColumn } from 'typeorm';
import { Store } from '../../catalog/entities/store.entity';

@Entity('store_delivery_configs')
export class StoreDeliveryConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'max_delivery_radius_km', type: 'decimal', precision: 5, scale: 2, default: 5.0 })
  maxDeliveryRadiusKm: number;

  @Column({ name: 'min_order_amount', type: 'decimal', precision: 10, scale: 2, default: 0.0 })
  minOrderAmount: number;

  @Column({ name: 'free_delivery_threshold', type: 'decimal', precision: 10, scale: 2, nullable: true })
  freeDeliveryThreshold: number;

  @Column({ name: 'default_delivery_fee', type: 'decimal', precision: 10, scale: 2, default: 30.0 })
  defaultDeliveryFee: number;

  @Column({ name: 'default_est_delivery_time_mins', default: 30 })
  defaultEstDeliveryTimeMins: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
