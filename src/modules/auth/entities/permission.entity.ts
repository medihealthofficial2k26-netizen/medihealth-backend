import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ unique: true })
  name: string; // e.g. MANAGE_STORES, MANAGE_CATALOG, MANAGE_ORDERS

  @Column({ name: 'module_name' })
  moduleName: string; // e.g. STORES, CATALOG, ORDERS

  @Column({ type: 'text', nullable: true })
  description: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
