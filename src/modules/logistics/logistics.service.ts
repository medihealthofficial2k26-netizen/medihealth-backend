import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { DeliveryAgent } from './entities/delivery-agent.entity';
import { DeliveryAgentLocation } from './entities/delivery-agent-location.entity';
import { Delivery } from './entities/delivery.entity';
import { DeliveryStatusHistory } from './entities/delivery-status-history.entity';
import { DeliveryColdChainLog } from './entities/delivery-cold-chain.entity';
import { Order } from '../orders/entities/order.entity';
import { Medicine } from '../catalog/entities/medicine.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { OrderOtp } from '../orders/entities/order-otp.entity';
import { OrderStatusHistory } from '../orders/entities/order-status-history.entity';
import { User } from '../auth/entities/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../notifications/email.service';
import { notifyCustomerOutForDeliveryWithOtp } from '../../common/utils/delivery-otp.util';

@Injectable()
export class LogisticsService {
  constructor(
    @InjectRepository(DeliveryAgent) private agentRepository: Repository<DeliveryAgent>,
    @InjectRepository(DeliveryAgentLocation) private locationRepository: Repository<DeliveryAgentLocation>,
    @InjectRepository(Delivery) private deliveryRepository: Repository<Delivery>,
    @InjectRepository(DeliveryStatusHistory) private statusHistoryRepository: Repository<DeliveryStatusHistory>,
    @InjectRepository(DeliveryColdChainLog) private coldChainRepository: Repository<DeliveryColdChainLog>,
    @InjectRepository(Order) private orderRepository: Repository<Order>,
    @InjectRepository(OrderItem) private orderItemRepository: Repository<OrderItem>,
    @InjectRepository(OrderOtp) private orderOtpRepository: Repository<OrderOtp>,
    @InjectRepository(OrderStatusHistory) private orderStatusHistoryRepository: Repository<OrderStatusHistory>,
    @InjectRepository(User) private userRepository: Repository<User>,
    private notificationsService: NotificationsService,
    private emailService: EmailService,
    private dataSource: DataSource,
  ) {}

  async registerAgent(userId: string, vehicleType: string, vehicleNumber?: string, licenseNumber?: string) {
    const agent = this.agentRepository.create({
      user: { id: userId } as any,
      vehicleType,
      vehicleNumber,
      drivingLicenseNumber: licenseNumber,
      status: 'OFFLINE',
    });
    return this.agentRepository.save(agent);
  }

  async updateLocation(agentId: string, latitude: number, longitude: number, heading?: number) {
    let location = await this.locationRepository.findOne({ where: { deliveryAgentId: agentId } });
    if (!location) {
      location = this.locationRepository.create({ deliveryAgentId: agentId });
    }
    location.latitude = latitude;
    location.longitude = longitude;
    location.geolocation = { type: 'Point', coordinates: [longitude, latitude] };
    location.heading = heading;
    const saved = await this.locationRepository.save(location);
    await this.agentRepository.update(agentId, { status: 'ONLINE' });
    return saved;
  }

  async assignDelivery(orderId: string, agentId: string) {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    const agent = await this.agentRepository.findOne({ where: { id: agentId } });
    if (!agent) throw new NotFoundException('Delivery agent not found');

    let delivery = await this.deliveryRepository.findOne({ where: { order: { id: orderId } } });
    if (!delivery) {
      delivery = this.deliveryRepository.create({
        order,
        deliveryAgent: agent,
        deliveryFeeEarned: order.deliveryFee,
        status: 'ASSIGNED',
      });
    } else {
      delivery.deliveryAgent = agent;
      delivery.status = 'ASSIGNED';
    }
    const saved = await this.deliveryRepository.save(delivery);

    await this.orderRepository.update(orderId, {
      deliveryAgentId: agentId,
      orderStatus: 'OUT_FOR_DELIVERY',
    });

    await this.logStatus(saved.id, 'ASSIGNED');
    await notifyCustomerOutForDeliveryWithOtp(this.dataSource, this.emailService, orderId);
    return saved;
    return saved;
  }

  async getOrCreateAgentForUser(userId: string): Promise<DeliveryAgent> {
    let agent = await this.agentRepository.findOne({
      where: { user: { id: userId } },
      relations: ['user'],
    });
    if (!agent) {
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (!user) throw new NotFoundException('Delivery user account not found');
      agent = this.agentRepository.create({
        user,
        vehicleType: 'MOTORCYCLE',
        status: 'ONLINE',
      });
      agent = await this.agentRepository.save(agent);
      agent.user = user;
    }
    return agent;
  }

  async getMyAgentProfile(userId: string) {
    const agent = await this.getOrCreateAgentForUser(userId);
    const deliveries = await this.deliveryRepository.find({
      where: { deliveryAgent: { id: agent.id } },
    });
    const activeCount = deliveries.filter(
      (d) => !['DELIVERED', 'CANCELLED', 'FAILED'].includes((d.status || '').toUpperCase()),
    ).length;
    const deliveredCount = deliveries.filter(
      (d) => (d.status || '').toUpperCase() === 'DELIVERED',
    ).length;
    const totalEarnings = deliveries
      .filter((d) => (d.status || '').toUpperCase() === 'DELIVERED')
      .reduce((sum, d) => sum + Number(d.deliveryFeeEarned || 0), 0);

    return {
      id: agent.id,
      userId: agent.user?.id || userId,
      name: `${agent.user?.firstName || ''} ${agent.user?.lastName || ''}`.trim() || 'Delivery Partner',
      phone: agent.user?.phone || '',
      email: agent.user?.email || '',
      vehicleType: agent.vehicleType,
      vehicleNumber: agent.vehicleNumber || '',
      drivingLicenseNumber: agent.drivingLicenseNumber || '',
      status: agent.status,
      rating: Number(agent.rating || 5),
      activeCount,
      deliveredCount,
      totalEarnings,
    };
  }

  async updateMyAgentStatus(
    userId: string,
    body: { status?: string; latitude?: number; longitude?: number; heading?: number },
  ) {
    const agent = await this.getOrCreateAgentForUser(userId);
    if (body.latitude !== undefined && body.longitude !== undefined) {
      await this.updateLocation(agent.id, body.latitude, body.longitude, body.heading);
    }
    if (body.status) {
      const normalized = body.status.trim().toUpperCase();
      if (!['ONLINE', 'OFFLINE', 'ON_DELIVERY'].includes(normalized)) {
        throw new BadRequestException('Status must be ONLINE, OFFLINE, or ON_DELIVERY');
      }
      agent.status = normalized;
      await this.agentRepository.save(agent);
    }
    return this.getMyAgentProfile(userId);
  }

  async getMyDeliveries(userId: string) {
    const agent = await this.getOrCreateAgentForUser(userId);
    const deliveries = await this.deliveryRepository.find({
      where: { deliveryAgent: { id: agent.id } },
      relations: ['order', 'order.store', 'order.user', 'order.items', 'order.items.medicine'],
      order: { createdAt: 'DESC' },
    });

    return deliveries.map((d) => {
      const o = d.order;
      const addr = o?.addressJson || {};
      const customerAddress = [addr.addressLine1, addr.addressLine2, addr.landmark, addr.city, addr.pinCode]
        .filter(Boolean)
        .join(', ');
      return {
        id: d.id,
        deliveryId: d.id,
        orderId: o?.id,
        orderNumber: o?.orderNumber || d.id.slice(0, 8),
        status: d.status,
        orderStatus: o?.orderStatus,
        paymentStatus: o?.paymentStatus,
        totalAmount: Number(o?.totalAmount || 0),
        deliveryFeeEarned: Number(d.deliveryFeeEarned || o?.deliveryFee || 0),
        failedReason: d.failedReason || null,
        pickupTime: d.pickupTime,
        deliveryTime: d.deliveryTime,
        createdAt: d.createdAt,
        store: o?.store
          ? {
              id: o.store.id,
              name: o.store.name,
              address: o.store.address,
              city: o.store.city,
              phone: o.store.phone,
            }
          : null,
        customer: {
          name:
            o?.patientName ||
            `${o?.user?.firstName || ''} ${o?.user?.lastName || ''}`.trim() ||
            'Customer',
          phone: o?.patientPhone || o?.user?.phone || '',
          address: customerAddress || 'Address on order',
          latitude: addr.latitude,
          longitude: addr.longitude,
        },
        items: (o?.items || []).map((item) => ({
          id: item.id,
          name: item.medicine?.name || 'Medicine',
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice || 0),
        })),
      };
    });
  }

  async updateDeliveryStatus(
    deliveryId: string,
    status: string,
    latitude?: number,
    longitude?: number,
    options?: { userId?: string; isAdmin?: boolean; failedReason?: string; otp?: string },
  ) {
    const delivery = await this.deliveryRepository.findOne({
      where: { id: deliveryId },
      relations: ['order', 'order.store', 'deliveryAgent', 'deliveryAgent.user'],
    });
    if (!delivery) throw new NotFoundException('Delivery not found');

    if (
      options?.userId &&
      !options?.isAdmin &&
      delivery.deliveryAgent?.user?.id &&
      delivery.deliveryAgent.user.id !== options.userId
    ) {
      throw new ForbiddenException('You are not assigned to this delivery.');
    }

    const nextStatus = status.trim().toUpperCase();
    const allowed = [
      'ASSIGNED',
      'EN_ROUTE_TO_STORE',
      'ARRIVED_AT_STORE',
      'PICKED_UP',
      'OUT_FOR_DELIVERY',
      'EN_ROUTE_TO_CUSTOMER',
      'DELIVERED',
      'FAILED',
    ];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException(`Unsupported delivery status: ${status}`);
    }

    if (nextStatus === 'DELIVERED') {
      const orderOtp = await this.orderOtpRepository.findOne({
        where: { order: { id: delivery.order.id } },
      });
      if (orderOtp && !orderOtp.isVerified && !options?.isAdmin) {
        if (!options?.otp?.trim()) {
          throw new BadRequestException(
            'Please enter the 4-digit Delivery OTP shared by the customer.',
          );
        }
        if (orderOtp.otpCode !== options.otp.trim()) {
          throw new BadRequestException('Invalid 4-digit doorstep delivery OTP');
        }
        orderOtp.isVerified = true;
        await this.orderOtpRepository.save(orderOtp);
      } else if (orderOtp && !orderOtp.isVerified && options?.otp?.trim()) {
        if (orderOtp.otpCode !== options.otp.trim()) {
          throw new BadRequestException('Invalid 4-digit doorstep delivery OTP');
        }
        orderOtp.isVerified = true;
        await this.orderOtpRepository.save(orderOtp);
      }
    }

    delivery.status = nextStatus;
    if (nextStatus === 'PICKED_UP' || nextStatus === 'OUT_FOR_DELIVERY' || nextStatus === 'EN_ROUTE_TO_CUSTOMER') {
      delivery.pickupTime = delivery.pickupTime || new Date();
    }
    if (nextStatus === 'DELIVERED') {
      delivery.deliveryTime = new Date();
    }
    if (nextStatus === 'FAILED' && options?.failedReason) {
      delivery.failedReason = options.failedReason.trim();
    }
    await this.deliveryRepository.save(delivery);

    await this.logStatus(deliveryId, nextStatus, latitude, longitude);

    const orderStatusMap: Record<string, string> = {
      PICKED_UP: 'OUT_FOR_DELIVERY',
      OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
      EN_ROUTE_TO_CUSTOMER: 'OUT_FOR_DELIVERY',
      DELIVERED: 'DELIVERED',
    };

    const wasOutForDelivery = delivery.order?.orderStatus === 'OUT_FOR_DELIVERY';
    const nextOrderStatus = orderStatusMap[nextStatus];
    if (nextOrderStatus && delivery.order) {
      const orderPatch: any = { orderStatus: nextOrderStatus };
      if (nextStatus === 'DELIVERED') {
        orderPatch.actualDeliveryTime = new Date();
        if (delivery.order.paymentStatus === 'PENDING') {
          orderPatch.paymentStatus = 'PAID';
        }
      }
      await this.orderRepository.update(delivery.order.id, orderPatch);
      await this.orderStatusHistoryRepository.save({
        order: { id: delivery.order.id } as Order,
        status: nextOrderStatus,
        notes:
          nextStatus === 'DELIVERED'
            ? 'Delivered to customer by delivery partner'
            : `Delivery partner status updated to ${nextStatus}`,
      });
      if (nextOrderStatus === 'OUT_FOR_DELIVERY' && !wasOutForDelivery) {
        await notifyCustomerOutForDeliveryWithOtp(
          this.dataSource,
          this.emailService,
          delivery.order.id,
        );
      }
    } else if (nextStatus === 'FAILED' && delivery.order) {
      await this.orderStatusHistoryRepository.save({
        order: { id: delivery.order.id } as Order,
        status: delivery.order.orderStatus,
        notes: `Delivery attempt failed: ${options?.failedReason || 'No reason provided'}`,
      });
    }

    if (delivery.deliveryAgent) {
      const nextAgentStatus =
        nextStatus === 'DELIVERED' || nextStatus === 'FAILED' ? 'ONLINE' : 'ON_DELIVERY';
      await this.agentRepository.update(delivery.deliveryAgent.id, { status: nextAgentStatus });
    }

    const riderName = delivery.deliveryAgent?.user
      ? `${delivery.deliveryAgent.user.firstName || ''} ${delivery.deliveryAgent.user.lastName || ''}`.trim()
      : 'Delivery Partner';

    await this.notificationsService
      .createPlatformNotification({
        recipientType: 'ADMIN',
        category: 'DELIVERY_STATUS_UPDATE',
        title: `Delivery ${nextStatus}: ${delivery.order?.orderNumber || deliveryId}`,
        message: `${riderName} marked order ${delivery.order?.orderNumber || ''} as ${nextStatus.replace(/_/g, ' ')}.`,
        referenceId: delivery.order?.id || delivery.id,
      })
      .catch(() => {});

    if (delivery.order?.store?.id) {
      await this.notificationsService
        .createPlatformNotification({
          recipientType: 'PHARMACY',
          recipientId: delivery.order.store.id,
          category: 'DELIVERY_STATUS_UPDATE',
          title: `Order ${delivery.order.orderNumber}: ${nextStatus.replace(/_/g, ' ')}`,
          message: `Delivery partner ${riderName} updated status to ${nextStatus.replace(/_/g, ' ')}.`,
          referenceId: delivery.order.id,
        })
        .catch(() => {});
    }

    return delivery;
  }

  async logColdChain(deliveryId: string, checkType: string, temperatureCelsius: number) {
    const delivery = await this.deliveryRepository.findOne({ where: { id: deliveryId } });
    if (!delivery) throw new NotFoundException('Delivery not found');

    const orderItems = await this.orderItemRepository.find({
      where: { order: { id: delivery.order?.id || (delivery as any).orderId } },
      relations: ['medicine'],
    });

    const hasColdChain = orderItems.some((i) => i.medicine?.isColdChainRequired);
    if (hasColdChain && temperatureCelsius > 8) {
      throw new BadRequestException('Cold-chain temperature exceeds safe limit (8°C)');
    }

    const log = this.coldChainRepository.create({
      delivery,
      checkType,
      temperatureCelsius,
    });
    return this.coldChainRepository.save(log);
  }

  async getDeliveryByOrder(orderId: string) {
    return this.deliveryRepository.findOne({
      where: { order: { id: orderId } },
      relations: ['deliveryAgent', 'deliveryAgent.user'],
    });
  }

  private async logStatus(deliveryId: string, status: string, latitude?: number, longitude?: number) {
    const entry = this.statusHistoryRepository.create({
      delivery: { id: deliveryId } as Delivery,
      status,
      latitude,
      longitude,
    });
    return this.statusHistoryRepository.save(entry);
  }
}
