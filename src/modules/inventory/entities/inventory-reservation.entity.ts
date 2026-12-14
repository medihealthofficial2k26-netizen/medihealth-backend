import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { StoreInventory } from './store-inventory.entity';
import { InventoryBatch } from './inventory-batch.entity';
import { User } from '../../auth/entities/user.entity';

@Entity('inventory_reservations')
export class InventoryReservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => StoreInventory, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_inventory_id' })
  storeInventory: StoreInventory;

  @ManyToOne(() => InventoryBatch, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batch_id' })
  batch: InventoryBatch;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'reserved_qty' })
  reservedQty: number;

  @Column({ name: 'expires_at', type: 'timestamp with time zone' })
  expiresAt: Date;

  @Column({ name: 'is_released', default: false })
  isReleased: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
