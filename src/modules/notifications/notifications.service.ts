import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PushNotification } from './entities/push-notification.entity';
import { SupportTicket } from './entities/support-ticket.entity';
import { TicketConversation } from './entities/ticket-conversation.entity';
import { AuditLog } from './entities/audit-log.entity';
import { SystemSetting } from './entities/system-setting.entity';
import { PlatformNotification, NotificationRecipientType } from './entities/platform-notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(PushNotification) private pushRepository: Repository<PushNotification>,
    @InjectRepository(SupportTicket) private ticketRepository: Repository<SupportTicket>,
    @InjectRepository(TicketConversation) private conversationRepository: Repository<TicketConversation>,
    @InjectRepository(AuditLog) private auditRepository: Repository<AuditLog>,
    @InjectRepository(SystemSetting) private settingsRepository: Repository<SystemSetting>,
    @InjectRepository(PlatformNotification) private platformNotifRepository: Repository<PlatformNotification>,
  ) {}

  async createPlatformNotification(params: {
    recipientType: NotificationRecipientType;
    recipientId?: string | null;
    category: string;
    title: string;
    message: string;
    referenceId?: string | null;
    metadataJson?: any;
  }) {
    const notif = this.platformNotifRepository.create({
      recipientType: params.recipientType,
      recipientId: params.recipientId || null,
      category: params.category,
      title: params.title,
      message: params.message,
      referenceId: params.referenceId || null,
      metadataJson: params.metadataJson || null,
      isRead: false,
    });
    return this.platformNotifRepository.save(notif);
  }

  async getPlatformNotifications(recipientType: NotificationRecipientType, recipientId?: string, limit = 50) {
    const qb = this.platformNotifRepository
      .createQueryBuilder('n')
      .where('n.recipientType = :recipientType', { recipientType });
    if (recipientId) {
      qb.andWhere('(n.recipientId = :recipientId OR n.recipientId IS NULL)', { recipientId });
    }
    const items = await qb.orderBy('n.createdAt', 'DESC').take(limit).getMany();
    const unreadCount = items.filter((i) => !i.isRead).length;
    return { data: items, unreadCount };
  }

  async markPlatformNotificationRead(id: string) {
    await this.platformNotifRepository.update(id, { isRead: true });
    return { success: true };
  }

  async markAllPlatformNotificationsRead(recipientType: NotificationRecipientType) {
    await this.platformNotifRepository.update({ recipientType, isRead: false }, { isRead: true });
    return { success: true };
  }

  async sendPush(userId: string, title: string, body: string) {
    const notification = this.pushRepository.create({
      user: { id: userId } as any,
      title,
      body,
      status: 'PENDING',
    });
    const saved = await this.pushRepository.save(notification);

    // In production: dispatch via FCM/APNs
    saved.status = 'SENT';
    saved.sentAt = new Date();
    return this.pushRepository.save(saved);
  }

  async createTicket(userId: string, subject: string, orderId?: string, priority = 'MEDIUM') {
    const ticket = this.ticketRepository.create({
      user: { id: userId } as any,
      order: orderId ? ({ id: orderId } as any) : null,
      subject,
      priority,
      status: 'OPEN',
    });
    return this.ticketRepository.save(ticket);
  }

  async replyToTicket(ticketId: string, senderId: string, message: string, attachments?: any) {
    const conversation = this.conversationRepository.create({
      ticket: { id: ticketId } as any,
      sender: { id: senderId } as any,
      message,
      attachmentsJson: attachments,
    });
    return this.conversationRepository.save(conversation);
  }

  async logAudit(userId: string | null, action: string, module: string, details?: any, ipAddress?: string) {
    const log = this.auditRepository.create({
      user: userId ? ({ id: userId } as any) : null,
      action,
      module,
      details,
      ipAddress,
    });
    return this.auditRepository.save(log);
  }

  async getSetting(key: string) {
    return this.settingsRepository.findOne({ where: { key } });
  }

  async setSetting(key: string, value: string, description?: string) {
    let setting = await this.settingsRepository.findOne({ where: { key } });
    if (!setting) {
      setting = this.settingsRepository.create({ key, value, description });
    } else {
      setting.value = value;
      if (description) setting.description = description;
    }
    return this.settingsRepository.save(setting);
  }
}
