import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Store } from '../../catalog/entities/store.entity';
import { Medicine } from '../../catalog/entities/medicine.entity';

@Entity('marg_item_mappings')
export class MargItemMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'marg_item_code' })
  margItemCode: string;

  @Column({ name: 'marg_item_name' })
  margItemName: string;

  @ManyToOne(() => Medicine, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'mapped_medicine_id' })
  mappedMedicine: Medicine;

  @Column({ name: 'mapping_status', default: 'UNMAPPED' })
  mappingStatus: string; // AUTO_MAPPED, MANUALLY_MAPPED, UNMAPPED

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
