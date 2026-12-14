import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PushNotification } from './entities/push-notification.entity';
import { SupportTicket } from './entities/support-ticket.entity';
import { TicketConversation } from './entities/ticket-conversation.entity';
import { AuditLog } from './entities/audit-log.entity';
import { SystemSetting } from './entities/system-setting.entity';
import { EmailLog } from './entities/email-log.entity';
import { PlatformNotification } from './entities/platform-notification.entity';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { EmailService } from './email.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PushNotification,
      SupportTicket,
      TicketConversation,
      AuditLog,
      SystemSetting,
      EmailLog,
      PlatformNotification,
    ]),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, EmailService],
  exports: [NotificationsService, EmailService, TypeOrmModule],
})
export class NotificationsModule {}
