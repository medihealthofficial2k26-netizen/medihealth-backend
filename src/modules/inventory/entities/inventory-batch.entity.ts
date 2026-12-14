import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { StoreInventory } from './store-inventory.entity';

@Entity('inventory_batches')
export class InventoryBatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => StoreInventory, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_inventory_id' })
  storeInventory: StoreInventory;

  @Column({ name: 'batch_number' })
  batchNumber: string;

  @Column({ name: 'expiry_date', type: 'date' })
  expiryDate: Date;

  @Column({ name: 'stock_qty', default: 0 })
  stockQty: number;

  @Column({ default: 'AVAILABLE' })
  status: string; // AVAILABLE, DAMAGED, EXPIRED, RETURNED

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
