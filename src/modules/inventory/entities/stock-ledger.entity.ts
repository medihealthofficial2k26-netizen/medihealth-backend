import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { StoreInventory } from './store-inventory.entity';
import { InventoryBatch } from './inventory-batch.entity';

@Entity('stock_ledger')
export class StockLedger {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => StoreInventory, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_inventory_id' })
  storeInventory: StoreInventory;

  @ManyToOne(() => InventoryBatch, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'batch_id' })
  batch: InventoryBatch;

  @Column({ name: 'qty_change' })
  qtyChange: number; // e.g. +100 for sync, -5 for order

  @Column({ name: 'movement_type' })
  movementType: string; // MARG_SYNC, MANUAL_ADJUSTMENT, CUSTOMER_ORDER, ORDER_CANCEL, EXPIRED_DISPOSAL

  @Column({ name: 'reference_id', nullable: true })
  referenceId: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
