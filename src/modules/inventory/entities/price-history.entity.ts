import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { StoreInventory } from './store-inventory.entity';

@Entity('price_history')
export class PriceHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => StoreInventory, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_inventory_id' })
  storeInventory: StoreInventory;

  @Column({ name: 'old_mrp', type: 'decimal', precision: 10, scale: 2, nullable: true })
  oldMrp: number;

  @Column({ name: 'new_mrp', type: 'decimal', precision: 10, scale: 2 })
  newMrp: number;

  @Column({ name: 'old_sale_price', type: 'decimal', precision: 10, scale: 2, nullable: true })
  oldSalePrice: number;

  @Column({ name: 'new_sale_price', type: 'decimal', precision: 10, scale: 2 })
  newSalePrice: number;

  @CreateDateColumn({ name: 'changed_at' })
  changedAt: Date;
}
