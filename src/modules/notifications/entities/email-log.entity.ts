import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('email_logs')
export class EmailLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 150 })
  recipient: string;

  @Column({ length: 255 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  bodyHtml: string;

  @Column({ type: 'text', nullable: true })
  bodyText: string;

  @Column({ length: 20, default: 'SENT' })
  status: 'SENT' | 'FAILED' | 'MOCK_SENT';

  @Column({ length: 30, default: 'MOCK' })
  provider: 'MOCK' | 'SMTP' | 'RESEND' | 'SENDGRID';

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn()
  sentAt: Date;
}
