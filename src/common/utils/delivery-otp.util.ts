import { DataSource } from 'typeorm';
import { Order } from '../../modules/orders/entities/order.entity';
import { OrderOtp } from '../../modules/orders/entities/order-otp.entity';
import { Delivery } from '../../modules/logistics/entities/delivery.entity';
import { EmailService } from '../../modules/notifications/email.service';

export async function ensureOrderOtpRecord(dataSource: DataSource, order: Order): Promise<OrderOtp> {
  const otpRepo = dataSource.getRepository(OrderOtp);
  let otpRecord = await otpRepo.findOne({
    where: { order: { id: order.id } },
  });

  const isExpired = otpRecord?.expiresAt ? new Date(otpRecord.expiresAt) <= new Date() : true;
  if (!otpRecord || otpRecord.isVerified || isExpired) {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    if (!otpRecord) {
      otpRecord = otpRepo.create({
        order,
        otpCode: code,
        expiresAt,
        isVerified: false,
      });
    } else {
      otpRecord.otpCode = code;
      otpRecord.expiresAt = expiresAt;
      otpRecord.isVerified = false;
    }
    otpRecord = await otpRepo.save(otpRecord);
  }

  return otpRecord;
}

export async function notifyCustomerOutForDeliveryWithOtp(
  dataSource: DataSource,
  emailService: EmailService,
  orderId: string,
  options?: {
    riderName?: string;
    riderPhone?: string;
  },
): Promise<{ otp: string; emailedTo: string | null } | null> {
  const orderRepo = dataSource.getRepository(Order);
  const order = await orderRepo.findOne({
    where: { id: orderId },
    relations: ['user', 'store'],
  });
  if (!order) return null;

  const otpRecord = await ensureOrderOtpRecord(dataSource, order);

  let riderName = options?.riderName;
  let riderPhone = options?.riderPhone;
  if (!riderName) {
    const delivery = await dataSource.getRepository(Delivery).findOne({
      where: { order: { id: order.id } },
      relations: ['deliveryAgent', 'deliveryAgent.user'],
    });
    if (delivery?.deliveryAgent?.user) {
      riderName =
        `${delivery.deliveryAgent.user.firstName || ''} ${delivery.deliveryAgent.user.lastName || ''}`.trim() ||
        undefined;
      riderPhone = delivery.deliveryAgent.user.phone || undefined;
    }
  }

  const recipientEmail =
    order.user?.email?.trim() || order.addressJson?.email?.trim() || null;

  if (recipientEmail) {
    await emailService
      .sendOutForDeliveryOtpEmail(recipientEmail, {
        orderNumber: order.orderNumber,
        otp: otpRecord.otpCode,
        patientName:
          order.patientName ||
          (order.user
            ? `${order.user.firstName || ''} ${order.user.lastName || ''}`.trim()
            : undefined),
        riderName,
        riderPhone,
        totalAmount: Number(order.totalAmount || 0),
        paymentStatus: order.paymentStatus,
      })
      .catch(() => {});
  }

  return {
    otp: otpRecord.otpCode,
    emailedTo: recipientEmail,
  };
}
