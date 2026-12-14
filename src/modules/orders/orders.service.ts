import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, MoreThan, In } from 'typeorm';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { OrderOtp } from './entities/order-otp.entity';
import { OrderStatusHistory } from './entities/order-status-history.entity';
import { StoreInventory } from '../inventory/entities/store-inventory.entity';
import { InventoryReservation } from '../inventory/entities/inventory-reservation.entity';
import { InventoryBatch } from '../inventory/entities/inventory-batch.entity';
import { Medicine } from '../catalog/entities/medicine.entity';
import { UnavailableMedicineRequest } from './entities/unavailable-medicine-request.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../notifications/email.service';
import { Delivery } from '../logistics/entities/delivery.entity';
import { notifyCustomerOutForDeliveryWithOtp } from '../../common/utils/delivery-otp.util';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(OrderStatusHistory)
    private statusHistoryRepository: Repository<OrderStatusHistory>,
    @InjectRepository(StoreInventory)
    private inventoryRepository: Repository<StoreInventory>,
    @InjectRepository(InventoryReservation)
    private reservationRepository: Repository<InventoryReservation>,
    @InjectRepository(InventoryBatch)
    private batchRepository: Repository<InventoryBatch>,
    @InjectRepository(Medicine)
    private medicineRepository: Repository<Medicine>,
    @InjectRepository(UnavailableMedicineRequest)
    private unavailableRepo: Repository<UnavailableMedicineRequest>,
    private notificationsService: NotificationsService,
    private emailService: EmailService,
    private dataSource: DataSource,
    @InjectQueue('orders') private ordersQueue: Queue,
  ) {}

  private maskOrderForCustomer(
    order: Order,
    extras?: {
      deliveryOtp?: string | null;
      deliveryOtpVerified?: boolean;
      deliveryPartner?: { name: string; phone: string } | null;
    },
  ) {
    return {
      ...order,
      deliveryOtp: extras?.deliveryOtp ?? null,
      deliveryOtpVerified: extras?.deliveryOtpVerified ?? false,
      deliveryPartner: extras?.deliveryPartner ?? null,
      store: order.store
        ? {
            id: order.store.id,
            maskedName: 'Verified Partner Pharmacy',
            city: order.store.city || 'West Bengal',
          }
        : null,
    };
  }

  private async enrichOrdersForCustomer(orders: Order[]) {
    if (orders.length === 0) return [];
    const orderIds = orders.map((o) => o.id);
    const [otps, deliveries] = await Promise.all([
      this.dataSource.getRepository(OrderOtp).find({
        where: { order: { id: In(orderIds) } },
        relations: ['order'],
      }),
      this.dataSource.getRepository(Delivery).find({
        where: { order: { id: In(orderIds) } },
        relations: ['order', 'deliveryAgent', 'deliveryAgent.user'],
      }),
    ]);

    const otpMap = new Map<string, OrderOtp>();
    for (const otp of otps) {
      if (otp.order?.id) otpMap.set(otp.order.id, otp);
    }

    const deliveryMap = new Map<string, Delivery>();
    for (const d of deliveries) {
      if (d.order?.id) deliveryMap.set(d.order.id, d);
    }

    return orders.map((o) => {
      const otpRow = otpMap.get(o.id);
      const delRow = deliveryMap.get(o.id);
      const riderUser = delRow?.deliveryAgent?.user;
      const riderName = riderUser
        ? `${riderUser.firstName || ''} ${riderUser.lastName || ''}`.trim()
        : '';
      return this.maskOrderForCustomer(o, {
        deliveryOtp:
          o.orderStatus !== 'CANCELLED' && otpRow && !otpRow.isVerified
            ? otpRow.otpCode
            : null,
        deliveryOtpVerified: Boolean(otpRow?.isVerified),
        deliveryPartner: riderUser
          ? { name: riderName || 'Delivery Partner', phone: riderUser.phone || '' }
          : null,
      });
    });
  }

  /**
   * Run Checkout & place order. Routes order to Admin Panel first (PENDING_ADMIN_ROUTING).
   * Pharmacy name is hidden from the customer.
   */
  async placeOrder(
    userId: string | null,
    storeId: string | null,
    items: { medicineId: string; quantity: number }[],
    addressJson: any,
    deliveryFee: number = 30.0,
    customerMeta?: {
      patientName?: string;
      patientPhone?: string;
      prescriptionId?: string;
      prescriptionImageUrl?: string;
    },
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const orderItemsToCreate: OrderItem[] = [];
      let subtotal = 0;

      for (const item of items) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.medicineId || '');
        if (!isUuid) {
          throw new BadRequestException(`Invalid medicineId "${item.medicineId}". Please search and select an available medicine.`);
        }

        let inventory: StoreInventory | null = null;
        if (storeId) {
          inventory = await queryRunner.manager.findOne(StoreInventory, {
            where: { store: { id: storeId }, medicine: { id: item.medicineId } },
            relations: ['medicine'],
          });
        } else {
          inventory = await queryRunner.manager.findOne(StoreInventory, {
            where: { medicine: { id: item.medicineId }, isAvailable: true },
            relations: ['medicine'],
          });
        }

        if (!inventory) {
          throw new NotFoundException(`Medicine not found in nearby pharmacy catalog.`);
        }

        const reservations = await queryRunner.manager.find(InventoryReservation, {
          where: {
            storeInventory: { id: inventory.id },
            expiresAt: MoreThan(new Date()),
            isReleased: false,
          },
        });

        const totalReserved = reservations.reduce((sum, res) => sum + res.reservedQty, 0);
        const availableStock = inventory.stockQty - totalReserved;

        if (item.quantity > availableStock) {
          throw new BadRequestException(
            `Only ${Math.max(0, availableStock)} units available in nearby pharmacy.`,
          );
        }

        const batch = await queryRunner.manager.findOne(InventoryBatch, {
          where: { storeInventory: { id: inventory.id }, status: 'AVAILABLE', stockQty: MoreThan(0) },
          order: { expiryDate: 'ASC' },
        });

        if (batch && userId) {
          const reservation = queryRunner.manager.create(InventoryReservation, {
            storeInventory: inventory,
            batch,
            user: { id: userId } as any,
            reservedQty: item.quantity,
            expiresAt: new Date(Date.now() + 15 * 60 * 1000),
            isReleased: false,
          });
          await queryRunner.manager.save(InventoryReservation, reservation);
        }

        const itemPrice = Number(inventory.salePrice);
        const totalPrice = itemPrice * item.quantity;
        subtotal += totalPrice;

        const orderItem = queryRunner.manager.create(OrderItem, {
          medicine: inventory.medicine,
          quantity: item.quantity,
          mrp: inventory.mrp,
          unitPrice: inventory.salePrice,
          totalPrice,
        });
        orderItemsToCreate.push(orderItem);
      }

      const totalAmount = subtotal + deliveryFee;
      const orderNumber = `MH-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const requiresPrescription = await Promise.all(
        items.map(async (item) => {
          const med = await queryRunner.manager.findOne(Medicine, { where: { id: item.medicineId } });
          return med?.isPrescriptionRequired;
        }),
      );

      const order = queryRunner.manager.create(Order, {
        orderNumber,
        user: userId ? ({ id: userId } as any) : null,
        store: storeId ? ({ id: storeId } as any) : null,
        patientName: customerMeta?.patientName || addressJson?.recipientName || 'Patient',
        patientPhone: customerMeta?.patientPhone || addressJson?.phone || '',
        prescriptionId: customerMeta?.prescriptionId || null,
        prescriptionImageUrl: customerMeta?.prescriptionImageUrl || null,
        addressJson,
        subtotal,
        deliveryFee,
        totalAmount,
        paymentStatus: 'PENDING',
        orderStatus: 'PENDING_ADMIN_ROUTING',
        prescriptionStatus: requiresPrescription.some(Boolean) ? 'PENDING_REVIEW' : 'NOT_REQUIRED',
      });

      const savedOrder = await queryRunner.manager.save(Order, order);

      for (const orderItem of orderItemsToCreate) {
        orderItem.order = savedOrder;
        await queryRunner.manager.save(OrderItem, orderItem);
      }

      const otpCode = Math.floor(1000 + Math.random() * 9000).toString();
      const orderOtp = queryRunner.manager.create(OrderOtp, {
        order: savedOrder,
        otpCode,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        isVerified: false,
      });
      await queryRunner.manager.save(OrderOtp, orderOtp);

      await queryRunner.manager.save(OrderStatusHistory, {
        order: savedOrder,
        status: 'PENDING_ADMIN_ROUTING',
        notes: 'Order received and routed to Admin Panel for nearest pharmacy assignment',
      });

      await queryRunner.commitTransaction();

      await this.notificationsService.createPlatformNotification({
        recipientType: 'ADMIN',
        category: 'MEDICINE_ORDER',
        title: `New Medicine Order ${orderNumber}`,
        message: `Order from ${savedOrder.patientName || 'Customer'} (₹${totalAmount}) awaiting Admin routing to nearest pharmacy & delivery partner.`,
        referenceId: savedOrder.id,
        metadataJson: { orderNumber, totalAmount, city: addressJson?.city },
      }).catch(() => {});

      try {
        await this.ordersQueue.add('order-placed', { orderId: savedOrder.id });
      } catch (queueErr) {
        // Fallback gracefully when queue / Redis is offline
      }

      return { order: this.maskOrderForCustomer(savedOrder), otp: otpCode };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async requestUnavailableMedicine(userId: string | null, data: any) {
    if (!data.medicineName) {
      throw new BadRequestException('medicineName is required.');
    }
    const reqEntity = this.unavailableRepo.create({
      user: userId ? ({ id: userId } as any) : null,
      medicineName: data.medicineName,
      quantity: Number(data.quantity) || 1,
      patientName: data.patientName || 'Patient',
      patientPhone: data.patientPhone || '',
      prescriptionImageUrl: data.prescriptionImageUrl || null,
      address: data.address || '',
      latitude: data.latitude ? Number(data.latitude) : null,
      longitude: data.longitude ? Number(data.longitude) : null,
      notes: data.notes || 'Requested via Order Now (unavailable within 10km)',
      status: 'PENDING_ADMIN',
    });
    const saved = await this.unavailableRepo.save(reqEntity);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'UNAVAILABLE_MEDICINE',
      title: `Unavailable Medicine Request: ${saved.medicineName}`,
      message: `${saved.patientName} (${saved.patientPhone || 'No phone'}) clicked "Order Now" for ${saved.medicineName} (Qty: ${saved.quantity}).`,
      referenceId: saved.id,
      metadataJson: { medicineName: saved.medicineName, address: saved.address },
    }).catch(() => {});

    return {
      success: true,
      request: saved,
      message: 'Request sent to Admin Panel! Our team will arrange the medicine and contact you shortly.',
    };
  }

  /**
   * Doorstep verification endpoint for delivery agent app.
   */
  async verifyDeliveryOtp(orderId: string, otpInput: string) {
    const otpRecord = await this.orderRepository.manager.findOne(OrderOtp, {
      where: { order: { id: orderId } },
      relations: ['order'],
    });

    if (!otpRecord || otpRecord.isVerified) {
      throw new BadRequestException('Verification OTP expired or invalid.');
    }

    if (otpRecord.otpCode !== otpInput) {
      throw new BadRequestException('Incorrect verification code.');
    }

    // Update states
    otpRecord.isVerified = true;
    await this.orderRepository.manager.save(OrderOtp, otpRecord);

    await this.orderRepository.update(orderId, {
      orderStatus: 'DELIVERED',
      paymentStatus: 'PAID', // In case of Cash On Delivery
      actualDeliveryTime: new Date(),
    });

    return { status: 'SUCCESS', message: 'Order delivered successfully' };
  }

  async getOrder(orderId: string, maskStore = true) {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items', 'items.medicine', 'store', 'user'],
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!maskStore) return order;
    const [enriched] = await this.enrichOrdersForCustomer([order]);
    return enriched;
  }

  async listUserOrders(userId: string | null, phone?: string) {
    const qb = this.orderRepository
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.items', 'items')
      .leftJoinAndSelect('items.medicine', 'medicine')
      .leftJoinAndSelect('o.store', 'store');

    if (userId && phone) {
      qb.where('(o.user_id = :userId OR o.patient_phone = :phone)', { userId, phone });
    } else if (userId) {
      qb.where('o.user_id = :userId', { userId });
    } else if (phone) {
      qb.where('o.patient_phone = :phone', { phone });
    } else {
      qb.orderBy('o.createdAt', 'DESC').take(20);
      const recent = await qb.getMany();
      return this.enrichOrdersForCustomer(recent);
    }

    const orders = await qb.orderBy('o.createdAt', 'DESC').getMany();
    return this.enrichOrdersForCustomer(orders);
  }

  async updateStatus(orderId: string, status: string, changedBy?: string, notes?: string) {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    const wasOutForDelivery = order.orderStatus === 'OUT_FOR_DELIVERY';
    await this.orderRepository.update(orderId, { orderStatus: status });
    await this.statusHistoryRepository.save({
      order: { id: orderId } as Order,
      status,
      changedBy: changedBy ? ({ id: changedBy } as any) : null,
      notes,
    });
    if (status === 'OUT_FOR_DELIVERY' && !wasOutForDelivery) {
      await notifyCustomerOutForDeliveryWithOtp(this.dataSource, this.emailService, orderId);
    }
    return { orderId, status };
  }

  async cancelOrder(orderId: string, reason: string) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const order = await queryRunner.manager.findOne(Order, {
        where: { id: orderId },
        relations: ['items'],
      });
      if (!order) throw new NotFoundException('Order not found');
      if (['DELIVERED', 'CANCELLED'].includes(order.orderStatus)) {
        throw new BadRequestException('Order cannot be cancelled');
      }

      await queryRunner.manager.update(Order, orderId, {
        orderStatus: 'CANCELLED',
        cancellationReason: reason,
      });

      const reservations = await queryRunner.manager.find(InventoryReservation, {
        where: { user: { id: order.user?.id || (order as any).userId }, isReleased: false },
      });
      for (const res of reservations) {
        res.isReleased = true;
        await queryRunner.manager.save(InventoryReservation, res);
      }

      await queryRunner.manager.save(OrderStatusHistory, {
        order,
        status: 'CANCELLED',
        notes: reason,
      });

      await queryRunner.commitTransaction();
      return { status: 'CANCELLED' };
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw e;
    } finally {
      await queryRunner.release();
    }
  }
}
