import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('compositions')
export class Composition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  name: string;

  @Column({ name: 'side_effects', type: 'text', nullable: true })
  sideEffects: string;

  @Column({ type: 'text', nullable: true })
  warnings: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
