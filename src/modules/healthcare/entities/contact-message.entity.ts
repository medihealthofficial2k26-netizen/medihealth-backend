import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('contact_messages')
export class ContactMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 100 })
  email: string;

  @Column({ length: 20, nullable: true })
  phone: string;

  @Column({ length: 200, nullable: true })
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ length: 20, default: 'UNREAD' })
  status: 'UNREAD' | 'READ' | 'REPLIED' | 'ARCHIVED';

  @Column({ type: 'text', nullable: true })
  replyNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
