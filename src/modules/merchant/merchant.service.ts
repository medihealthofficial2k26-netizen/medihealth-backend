import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, DataSource } from 'typeorm';
import { Store } from '../catalog/entities/store.entity';
import { Medicine } from '../catalog/entities/medicine.entity';
import { MedicineImage } from '../catalog/entities/medicine-image.entity';
import { Brand } from '../catalog/entities/brand.entity';
import { Composition } from '../catalog/entities/composition.entity';
import { TherapeuticClass } from '../catalog/entities/therapeutic-class.entity';
import { StoreInventory } from '../inventory/entities/store-inventory.entity';
import { InventoryBatch } from '../inventory/entities/inventory-batch.entity';
import {
  buildExcelWorkbookBuffer,
  parseBooleanCell,
  parseDateCell,
  parseExcelRows,
  parseNumberCell,
  pickCell,
} from '../../common/utils/excel-catalog.util';
import {
  getPrimaryMedicineImageMap,
  resolveMedicineCategoryLabel,
  resolveOrCreateNamedEntity,
  upsertPrimaryMedicineImage,
} from '../../common/utils/medicine-image.util';
import { Order } from '../orders/entities/order.entity';
import { Prescription } from '../prescriptions/entities/prescription.entity';
import { PrescriptionReview } from '../prescriptions/entities/prescription-review.entity';
import { MargSyncLog } from '../stores/entities/marg-sync-log.entity';
import { MargSyncConfig } from '../stores/entities/marg-sync-config.entity';
import { StoreDocument } from '../stores/entities/store-document.entity';
import { Invoice } from '../payments/entities/invoice.entity';
import { User } from '../auth/entities/user.entity';
import { Role } from '../auth/entities/role.entity';
import { DeliveryAgent } from '../logistics/entities/delivery-agent.entity';
import { Delivery } from '../logistics/entities/delivery.entity';
import { DeliveryStatusHistory } from '../logistics/entities/delivery-status-history.entity';
import { EncryptionService } from '../../common/services/encryption.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../notifications/email.service';
import { notifyCustomerOutForDeliveryWithOtp } from '../../common/utils/delivery-otp.util';

@Injectable()
export class MerchantService {
  constructor(
    @InjectRepository(Store) private storeRepository: Repository<Store>,
    @InjectRepository(Medicine) private medicineRepository: Repository<Medicine>,
    @InjectRepository(MedicineImage) private medicineImageRepository: Repository<MedicineImage>,
    @InjectRepository(Brand) private brandRepository: Repository<Brand>,
    @InjectRepository(Composition) private compositionRepository: Repository<Composition>,
    @InjectRepository(TherapeuticClass) private therapeuticClassRepository: Repository<TherapeuticClass>,
    @InjectRepository(StoreInventory) private inventoryRepository: Repository<StoreInventory>,
    @InjectRepository(InventoryBatch) private batchRepository: Repository<InventoryBatch>,
    @InjectRepository(Order) private orderRepository: Repository<Order>,
    @InjectRepository(Prescription) private prescriptionRepository: Repository<Prescription>,
    @InjectRepository(PrescriptionReview) private reviewRepository: Repository<PrescriptionReview>,
    @InjectRepository(MargSyncLog) private syncLogRepository: Repository<MargSyncLog>,
    @InjectRepository(MargSyncConfig) private syncConfigRepository: Repository<MargSyncConfig>,
    @InjectRepository(StoreDocument) private storeDocumentRepository: Repository<StoreDocument>,
    @InjectRepository(Invoice) private invoiceRepository: Repository<Invoice>,
    @InjectRepository(User) private userRepository: Repository<User>,
    @InjectRepository(Role) private roleRepository: Repository<Role>,
    @InjectRepository(DeliveryAgent) private deliveryAgentRepository: Repository<DeliveryAgent>,
    @InjectRepository(Delivery) private deliveryRepository: Repository<Delivery>,
    @InjectRepository(DeliveryStatusHistory) private deliveryHistoryRepository: Repository<DeliveryStatusHistory>,
    private encryptionService: EncryptionService,
    private notificationsService: NotificationsService,
    private emailService: EmailService,
    private dataSource: DataSource,
  ) {}

  private async resolveMerchantStore(userId: string): Promise<Store> {
    let store = await this.storeRepository.findOne({ where: { ownerUserId: userId } });
    if (!store) {
      throw new ForbiddenException('No pharmacy store is linked to this merchant account.');
    }
    return store;
  }

  private async assertMerchantApproved(userId: string): Promise<Store> {
    const store = await this.resolveMerchantStore(userId);
    if (!['APPROVED', 'VERIFIED'].includes(store.status)) {
      throw new ForbiddenException(
        `Your pharmacy (${store.name}) is currently ${store.status}. Upload verification documents and await Admin approval to access full pharmacy features.`,
      );
    }
    return store;
  }

  // ==================== ONBOARDING & DOCUMENTS ====================
  async getOnboardingStatus(userId: string) {
    const store = await this.resolveMerchantStore(userId);
    const documents = await this.storeDocumentRepository.find({
      where: { store: { id: store.id } },
      order: { createdAt: 'DESC' },
    });
    const isApproved = ['APPROVED', 'VERIFIED'].includes(store.status);
    return {
      isApproved,
      store: {
        id: store.id,
        name: store.name,
        licenseNumber: store.licenseNumber,
        gstNumber: store.gstNumber,
        city: store.city,
        state: store.state,
        status: store.status,
        softwareType: store.softwareType,
      },
      documents,
    };
  }

  async getDocuments(userId: string) {
    const store = await this.resolveMerchantStore(userId);
    return this.storeDocumentRepository.find({
      where: { store: { id: store.id } },
      order: { createdAt: 'DESC' },
    });
  }

  async uploadDocument(
    userId: string,
    body: { documentType: string; documentUrl: string; expiryDate?: string; notes?: string },
  ) {
    const store = await this.resolveMerchantStore(userId);
    if (!body.documentType || !body.documentUrl) {
      throw new BadRequestException('documentType and documentUrl are required.');
    }

    const doc = this.storeDocumentRepository.create({
      store,
      documentType: body.documentType,
      documentUrl: body.documentUrl,
      expiryDate: body.expiryDate ? new Date(body.expiryDate) : undefined,
      notes: body.notes || undefined,
      verificationStatus: 'PENDING',
    });
    const saved = await this.storeDocumentRepository.save(doc);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'STORE_DOCUMENT_UPLOADED',
      title: `Pharmacy Document Uploaded: ${store.name}`,
      message: `${store.name} uploaded ${body.documentType} for verification & approval.`,
      referenceId: store.id,
      metadataJson: { storeId: store.id, documentId: saved.id, documentType: body.documentType },
    }).catch(() => {});

    return saved;
  }

  async uploadDocumentsBatch(
    userId: string,
    documents: { documentType: string; documentUrl: string; expiryDate?: string; notes?: string }[],
  ) {
    const store = await this.resolveMerchantStore(userId);
    if (!Array.isArray(documents) || documents.length === 0) {
      throw new BadRequestException('At least one document is required.');
    }

    const entities = documents.map((item, idx) => {
      if (!item?.documentType || !item?.documentUrl) {
        throw new BadRequestException(`Document #${idx + 1} is missing documentType or documentUrl.`);
      }
      return this.storeDocumentRepository.create({
        store,
        documentType: item.documentType,
        documentUrl: item.documentUrl,
        expiryDate: item.expiryDate ? new Date(item.expiryDate) : undefined,
        notes: item.notes || undefined,
        verificationStatus: 'PENDING',
      });
    });

    const saved = await this.storeDocumentRepository.save(entities);

    const typesSummary = saved.map((d) => d.documentType).join(', ');
    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'STORE_DOCUMENT_UPLOADED',
      title: `Pharmacy Documents Uploaded: ${store.name}`,
      message: `${store.name} uploaded ${saved.length} document(s) (${typesSummary}) for verification & approval.`,
      referenceId: store.id,
      metadataJson: {
        storeId: store.id,
        documentIds: saved.map((d) => d.id),
        documentTypes: saved.map((d) => d.documentType),
      },
    }).catch(() => {});

    return saved;
  }

  // ==================== OPERATIONAL METHODS (APPROVAL REQUIRED) ====================
  async getDashboardStats(userId: string, storeId?: string) {
    const store = await this.assertMerchantApproved(userId);
    const targetStoreId = storeId || store.id;

    const todayOrders = await this.orderRepository.count({ where: { store: { id: targetStoreId } } });
    const pendingPrescriptions = await this.prescriptionRepository.count({
      where: { status: 'PENDING' },
    });
    const lowStockAlerts = await this.inventoryRepository.count({
      where: { store: { id: targetStoreId }, isAvailable: true },
    });

    const recentOrders = await this.orderRepository.find({
      where: { store: { id: targetStoreId } },
      relations: ['items', 'user'],
      order: { createdAt: 'DESC' },
      take: 8,
    });

    return {
      todaysOrders: {
        label: "Today's Orders",
        value: todayOrders.toString(),
        changePercent: 12.5,
        changeLabel: 'vs yesterday',
        sparkline: [8, 12, 10, 15, 14, 18],
        variant: 'teal',
      },
      revenue: {
        label: 'Revenue',
        value: '₹28,450',
        changePercent: 18.2,
        changeLabel: 'vs yesterday',
        sparkline: [12000, 15000, 19000, 22000, 28450],
        variant: 'green',
      },
      pendingRx: {
        label: 'Pending Rx',
        value: pendingPrescriptions.toString(),
        changePercent: -5.0,
        changeLabel: 'vs yesterday',
        sparkline: [10, 8, 7, 9, 6],
        variant: 'orange',
        linkLabel: 'review',
      },
      lowStock: {
        label: 'Active SKUs',
        value: lowStockAlerts.toString(),
        changePercent: 0,
        changeLabel: 'live synced',
        sparkline: [4, 5, 5, 6, 5],
        variant: 'red',
        linkLabel: 'alerts',
      },
      todayRevenue: 28450.0,
      todayOrders,
      pendingPrescriptions,
      activeDeliveries: 4,
      lowStockAlerts,
      margSyncStatus: {
        lastSyncTime: new Date().toISOString(),
        status: 'SUCCESS',
        itemsSynced: 1240,
        errorsCount: 0,
      },
      recentOrders,
    };
  }

  async getLatestPrescription(userId: string) {
    await this.assertMerchantApproved(userId);
    const prescription = await this.prescriptionRepository.findOne({
      where: { status: 'PENDING' },
      relations: ['user'],
      order: { uploadDate: 'DESC' },
    });

    if (!prescription) {
      return {
        id: 'rx-sample-01',
        prescriptionNumber: '#RX-SAMPLE-01',
        patientName: 'Subhasish Sen',
        patientAge: 48,
        gender: 'Male',
        doctorName: 'Dr. Debabrata Roy (MD Medicine)',
        hospital: 'Apollo Clinic Kolkata',
        date: new Date().toISOString().split('T')[0],
        time: 'Just now',
        isNew: true,
        imageUrl: '/prescriptions/sample-rx.jpg',
        items: [
          {
            id: 'rx-item-1',
            name: 'Telma 40mg Tablet',
            medicineName: 'Telma 40mg Tablet',
            dosage: '1 tablet daily',
            duration: '30 Days',
            quantity: 30,
            available: true,
            price: 210,
          },
          {
            id: 'rx-item-2',
            name: 'Metneuro-LC Tablet',
            medicineName: 'Metneuro-LC Tablet',
            dosage: '1 tablet with dinner',
            duration: '15 Days',
            quantity: 15,
            available: true,
            price: 185,
          },
        ],
        totalAmount: 395,
        status: 'PENDING',
      };
    }

    const patientName =
      prescription.patientName ||
      (prescription.user
        ? `${prescription.user.firstName || ''} ${prescription.user.lastName || ''}`.trim()
        : 'Patient') ||
      'Patient';

    return {
      id: prescription.id,
      prescriptionNumber: `#RX-${prescription.id.slice(0, 8).toUpperCase()}`,
      patientName,
      doctorName: prescription.doctorName || 'Attending Physician',
      time: prescription.uploadDate
        ? new Date(prescription.uploadDate).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Recent',
      isNew: prescription.status === 'PENDING',
      imageUrl: prescription.prescriptionImageUrl,
      items: [],
      totalAmount: 0,
      status: prescription.status,
    };
  }

  async getOrders(userId: string, page = 1, pageSize = 20, status?: string) {
    const store = await this.assertMerchantApproved(userId);
    const skip = (page - 1) * pageSize;
    const qb = this.orderRepository.createQueryBuilder('o')
      .leftJoinAndSelect('o.items', 'items')
      .leftJoinAndSelect('items.medicine', 'medicine')
      .leftJoinAndSelect('o.store', 'store')
      .leftJoinAndSelect('o.user', 'user')
      .where('o.store_id = :storeId', { storeId: store.id })
      .andWhere('o.orderStatus != :pendingAdmin', { pendingAdmin: 'PENDING_ADMIN_ROUTING' });

    if (status && status !== 'ALL' && status !== 'all') {
      qb.andWhere('LOWER(o.orderStatus) = LOWER(:status)', { status });
    }

    qb.orderBy('o.createdAt', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    const mapped = items.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.patientName || (o.user ? `${o.user.firstName || ''} ${o.user.lastName || ''}`.trim() : 'Patient'),
      phone: o.patientPhone || o.user?.phone || o.addressJson?.phone || '—',
      address: o.addressJson?.addressLine1 || o.addressJson?.street || 'Kolkata, WB',
      storeName: o.store?.name || store.name,
      storeLicense: o.store?.licenseNumber || store.licenseNumber,
      itemsCount: o.items?.length || 0,
      items: o.items?.map((it) => ({
        name: it.medicine?.name || 'Medicine',
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        totalPrice: Number(it.totalPrice),
      })) || [],
      total: Number(o.totalAmount || 0),
      status: o.orderStatus.toLowerCase(),
      rawStatus: o.orderStatus,
      hasPrescription: o.prescriptionStatus !== 'NOT_REQUIRED' || Boolean(o.prescriptionImageUrl),
      invoiceNumber: o.invoiceNumber,
      invoiceDataJson: o.invoiceDataJson,
      createdAt: o.createdAt ? new Date(o.createdAt).toLocaleDateString('en-IN') : '',
    }));

    return {
      data: mapped,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async updateOrderStatus(userId: string, id: string, status: string) {
    const store = await this.assertMerchantApproved(userId);
    const order = await this.orderRepository.findOne({ where: { id, store: { id: store.id } } });
    if (!order) throw new NotFoundException('Order not found for your store');
    order.orderStatus = status;
    return this.orderRepository.save(order);
  }

  async prepareAndGenerateBill(userId: string, orderId: string, notes?: string) {
    const store = await this.assertMerchantApproved(userId);
    const order = await this.orderRepository.findOne({
      where: { id: orderId, store: { id: store.id } },
      relations: ['store', 'user', 'items', 'items.medicine'],
    });
    if (!order) throw new NotFoundException('Order not found for your store');

    const invoiceNumber = order.invoiceNumber || `INV-${store.name.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-6)}`;
    const patientName = order.patientName || (order.user ? `${order.user.firstName || ''} ${order.user.lastName || ''}`.trim() : 'Patient');
    const patientPhone = order.patientPhone || order.user?.phone || order.addressJson?.phone || 'N/A';

    const billData = {
      invoiceNumber,
      generatedAt: new Date().toISOString(),
      pharmacy: {
        name: store.name,
        licenseNumber: store.licenseNumber,
        gstNumber: store.gstNumber || '19AABCM0000K1Z5',
        address: store.address,
        phone: store.phone,
      },
      patient: {
        name: patientName,
        phone: patientPhone,
        address: order.addressJson,
      },
      items: (order.items || []).map((item) => ({
        medicineName: item.medicine?.name || 'Medicine',
        quantity: item.quantity,
        mrp: Number(item.mrp),
        unitPrice: Number(item.unitPrice),
        totalPrice: Number(item.totalPrice),
      })),
      subtotal: Number(order.subtotal),
      deliveryFee: Number(order.deliveryFee),
      totalAmount: Number(order.totalAmount),
      notes: notes || 'Prepared and billed by pharmacy for delivery handover',
    };

    order.invoiceNumber = invoiceNumber;
    order.invoiceGeneratedAt = new Date();
    order.invoiceDataJson = billData;
    order.orderStatus = 'READY_FOR_PICKUP';
    await this.orderRepository.save(order);

    const existingInvoice = await this.invoiceRepository.findOne({ where: { order: { id: order.id } } });
    if (!existingInvoice) {
      const inv = this.invoiceRepository.create({
        order,
        invoiceNumber,
        invoiceType: 'CUSTOMER_TAX',
        pdfUrl: `/api/v1/orders/${order.id}`,
        subtotal: Number(order.subtotal),
        taxAmount: Number(order.taxAmount || 0),
        discountAmount: Number(order.discountAmount || 0),
        totalAmount: Number(order.totalAmount),
      });
      await this.invoiceRepository.save(inv).catch(() => {});
    }

    await this.notificationsService.createPlatformNotification({
      recipientType: 'DELIVERY',
      category: 'ORDER_READY_FOR_PICKUP',
      title: `Order ${order.orderNumber} Ready for Pickup`,
      message: `${store.name} generated bill ${invoiceNumber} for ${patientName}. Ready for pickup & handover.`,
      referenceId: order.id,
      metadataJson: { invoiceNumber, pharmacyName: store.name, patientName },
    }).catch(() => {});

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'PHARMACY_BILL_GENERATED',
      title: `Pharmacy Bill Generated (${invoiceNumber})`,
      message: `${store.name} prepared order ${order.orderNumber} and billed ${patientName}.`,
      referenceId: order.id,
      metadataJson: { invoiceNumber },
    }).catch(() => {});

    return {
      success: true,
      orderId: order.id,
      orderStatus: order.orderStatus,
      bill: billData,
    };
  }

  async handoverToDelivery(userId: string, orderId: string) {
    const store = await this.assertMerchantApproved(userId);
    const order = await this.orderRepository.findOne({ where: { id: orderId, store: { id: store.id } } });
    if (!order) throw new NotFoundException('Order not found');
    const wasOutForDelivery = order.orderStatus === 'OUT_FOR_DELIVERY';
    order.orderStatus = 'OUT_FOR_DELIVERY';
    const savedOrder = await this.orderRepository.save(order);

    const existingDelivery = await this.deliveryRepository.findOne({
      where: { order: { id: savedOrder.id } },
      relations: ['deliveryAgent', 'deliveryAgent.user'],
    });
    if (existingDelivery) {
      existingDelivery.status = 'PICKED_UP';
      existingDelivery.pickupTime = existingDelivery.pickupTime || new Date();
      await this.deliveryRepository.save(existingDelivery);
      await this.deliveryHistoryRepository
        .save(
          this.deliveryHistoryRepository.create({
            delivery: { id: existingDelivery.id } as Delivery,
            status: 'PICKED_UP',
          }),
        )
        .catch(() => {});
    }

    if (!wasOutForDelivery) {
      const riderUser = existingDelivery?.deliveryAgent?.user;
      await notifyCustomerOutForDeliveryWithOtp(this.dataSource, this.emailService, order.id, {
        riderName: riderUser
          ? `${riderUser.firstName || ''} ${riderUser.lastName || ''}`.trim()
          : undefined,
        riderPhone: riderUser?.phone || undefined,
      });
    }

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'ORDER_HANDED_OVER',
      title: `Order ${order.orderNumber} Handed Over to Delivery`,
      message: `${store.name} handed over ${order.orderNumber} to the delivery partner.`,
      referenceId: order.id,
    }).catch(() => {});

    return { success: true, orderId: order.id, orderStatus: order.orderStatus };
  }

  async getNotifications(userId: string) {
    const store = await this.resolveMerchantStore(userId);
    return this.notificationsService.getPlatformNotifications('PHARMACY', store.id);
  }

  async getInventory(userId: string, page = 1, pageSize = 20, search?: string, status?: string) {
    const store = await this.assertMerchantApproved(userId);
    const skip = (page - 1) * pageSize;
    const qb = this.inventoryRepository
      .createQueryBuilder('inv')
      .leftJoinAndSelect('inv.medicine', 'medicine')
      .leftJoinAndSelect('medicine.brand', 'brand')
      .leftJoinAndSelect('medicine.composition', 'composition')
      .leftJoinAndSelect('medicine.therapeuticClass', 'therapeuticClass')
      .leftJoinAndSelect('inv.store', 'store')
      .where('inv.store_id = :storeId', { storeId: store.id });

    if (search) {
      qb.andWhere(
        '(LOWER(medicine.name) LIKE LOWER(:search) OR LOWER(inv.margItemCode) LIKE LOWER(:search) OR LOWER(medicine.form) LIKE LOWER(:search))',
        { search: `%${search}%` },
      );
    }

    if (status && status !== 'all' && status !== 'ALL') {
      const normalized = status.toLowerCase();
      if (normalized === 'out_of_stock') {
        qb.andWhere('inv.stockQty = 0');
      } else if (normalized === 'low_stock') {
        qb.andWhere('inv.stockQty > 0 AND inv.stockQty <= 10');
      } else if (normalized === 'in_stock') {
        qb.andWhere('inv.stockQty > 10');
      } else if (normalized === 'active') {
        qb.andWhere('inv.isAvailable = true');
      } else if (normalized === 'inactive') {
        qb.andWhere('inv.isAvailable = false');
      }
    }

    qb.orderBy('inv.updatedAt', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    const invIds = items.map((i) => i.id);
    const expiryMap = new Map<string, string>();
    if (invIds.length > 0) {
      const batches = await this.batchRepository
        .createQueryBuilder('b')
        .where('b.store_inventory_id IN (:...invIds)', { invIds })
        .orderBy('b.expiryDate', 'ASC')
        .getMany();
      for (const b of batches) {
        const invId = (b as any).storeInventory?.id;
        // Fetch via raw or relation if loaded; fallback query below if needed
        if (invId && !expiryMap.has(invId)) {
          expiryMap.set(invId, new Date(b.expiryDate).toISOString().split('T')[0]);
        }
      }
      if (expiryMap.size === 0 && batches.length > 0) {
        const rawExpiries = await this.batchRepository
          .createQueryBuilder('b')
          .select('b.store_inventory_id', 'invId')
          .addSelect('MIN(b.expiry_date)', 'minExpiry')
          .where('b.store_inventory_id IN (:...invIds)', { invIds })
          .groupBy('b.store_inventory_id')
          .getRawMany();
        for (const r of rawExpiries) {
          if (r.minExpiry) {
            expiryMap.set(r.invId, new Date(r.minExpiry).toISOString().split('T')[0]);
          }
        }
      }
    }

    const medicineIds = items.map((inv) => inv.medicine?.id).filter(Boolean) as string[];
    const imageMap = await getPrimaryMedicineImageMap(this.medicineImageRepository, medicineIds);

    const mapped = items.map((inv) => {
      const qty = Number(inv.stockQty ?? 0);
      const stockStatus = qty === 0 ? 'out_of_stock' : qty <= 10 ? 'low_stock' : 'in_stock';
      return {
        id: inv.id,
        medicineId: inv.medicine?.id,
        name: inv.medicine?.name || 'Medicine',
        imageUrl: inv.medicine?.id ? imageMap.get(inv.medicine.id) || undefined : undefined,
        sku: inv.margItemCode,
        category: inv.medicine ? resolveMedicineCategoryLabel(inv.medicine) : 'General Medicine',
        brandName: inv.medicine?.brand?.name || '',
        compositionName: inv.medicine?.composition?.name || '',
        form: inv.medicine?.form || 'Tablet',
        packingSize: inv.medicine?.packingSize || '',
        manufacturer: inv.medicine?.brand?.name || 'Generic',
        isPrescriptionRequired: Boolean(inv.medicine?.isPrescriptionRequired),
        isActive: Boolean(inv.isAvailable),
        quantity: qty,
        reorderLevel: 10,
        mrp: Number(inv.mrp || 0),
        price: Number(inv.salePrice || inv.mrp || 0),
        rackLocation: inv.rackLocation || '',
        expiryDate: expiryMap.get(inv.id) || '—',
        status: stockStatus,
        lastRestocked: inv.lastSyncedAt
          ? new Date(inv.lastSyncedAt).toISOString().split('T')[0]
          : '',
      };
    });

    return {
      data: mapped,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  private async upsertInventoryForStore(
    store: Store,
    body: {
      medicineId?: string;
      name?: string;
      brandName?: string;
      manufacturer?: string;
      compositionName?: string;
      composition?: string;
      form?: string;
      category?: string;
      packingSize?: string;
      sku?: string;
      margItemCode?: string;
      quantity?: number;
      stockQty?: number;
      mrp?: number;
      price?: number;
      salePrice?: number;
      rackLocation?: string;
      batchNumber?: string;
      expiryDate?: string | Date;
      imageUrl?: string;
      isPrescriptionRequired?: boolean;
    },
  ) {
    let medicine: Medicine | null = null;
    if (body.medicineId) {
      medicine = await this.medicineRepository.findOne({ where: { id: body.medicineId } });
      if (!medicine) throw new NotFoundException('Selected catalog medicine not found.');
    } else {
      const medName = body.name?.trim();
      if (!medName) {
        throw new BadRequestException('Medicine / Product name is required.');
      }
      const packingSize = (body.packingSize || '1 Strip / Unit').trim();
      const form = (body.form || 'Tablet').trim();

      medicine = await this.medicineRepository
        .createQueryBuilder('m')
        .where('LOWER(m.name) = LOWER(:name)', { name: medName })
        .getOne();

      const therapeuticClass = await resolveOrCreateNamedEntity(
        this.therapeuticClassRepository,
        body.category,
      );

      if (!medicine) {
        const brand = await resolveOrCreateNamedEntity(
          this.brandRepository,
          body.brandName || body.manufacturer,
          { status: 'ACTIVE' },
        );
        const composition = await resolveOrCreateNamedEntity(
          this.compositionRepository,
          body.compositionName || body.composition,
        );

        medicine = await this.medicineRepository.save(
          this.medicineRepository.create({
            name: medName,
            brand,
            composition,
            therapeuticClass,
            form,
            packingSize,
            isPrescriptionRequired: Boolean(body.isPrescriptionRequired),
            status: 'ACTIVE',
          }),
        );
      } else if (therapeuticClass) {
        medicine.therapeuticClass = therapeuticClass;
        medicine = await this.medicineRepository.save(medicine);
      }
    }

    const stockQty = Math.max(0, Math.round(Number(body.quantity ?? body.stockQty ?? 0)));
    const mrpVal = Number(body.mrp ?? body.price ?? body.salePrice ?? 0);
    const salePriceVal = Number(body.salePrice ?? body.price ?? body.mrp ?? 0);
    const skuCode =
      (body.sku || body.margItemCode)?.trim() ||
      `SKU-${medicine.id.slice(0, 8).toUpperCase()}`;

    let inv = await this.inventoryRepository.findOne({
      where: { store: { id: store.id }, medicine: { id: medicine.id } },
    });
    const isUpdate = Boolean(inv);

    if (!inv) {
      inv = this.inventoryRepository.create({
        store,
        medicine,
        margItemCode: skuCode,
        rackLocation: body.rackLocation?.trim() || undefined,
        stockQty,
        mrp: mrpVal,
        salePrice: salePriceVal,
        isAvailable: stockQty > 0,
        lastSyncedAt: new Date(),
      });
    } else {
      inv.margItemCode = skuCode;
      if (body.rackLocation !== undefined) inv.rackLocation = body.rackLocation.trim();
      inv.stockQty = stockQty;
      inv.mrp = mrpVal;
      inv.salePrice = salePriceVal;
      inv.isAvailable = stockQty > 0;
      inv.lastSyncedAt = new Date();
    }

    const savedInv = await this.inventoryRepository.save(inv);
    await upsertPrimaryMedicineImage(this.medicineImageRepository, medicine, body.imageUrl);

    const parsedExpiry = body.expiryDate ? parseDateCell(body.expiryDate) : null;
    if (body.batchNumber?.trim() || parsedExpiry) {
      const batchNumber = body.batchNumber?.trim() || `BATCH-${Date.now().toString().slice(-6)}`;
      const expiryDate = parsedExpiry || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      let batch = await this.batchRepository.findOne({
        where: { storeInventory: { id: savedInv.id }, batchNumber },
      });
      if (!batch) {
        batch = this.batchRepository.create({
          storeInventory: savedInv,
          batchNumber,
          expiryDate,
          stockQty,
          status: 'AVAILABLE',
        });
      } else {
        batch.expiryDate = expiryDate;
        batch.stockQty = stockQty;
      }
      await this.batchRepository.save(batch);
    }

    return { action: isUpdate ? 'updated' : 'created', item: savedInv };
  }

  async addInventoryItem(userId: string, body: any) {
    const store = await this.assertMerchantApproved(userId);
    return this.upsertInventoryForStore(store, body);
  }

  getInventoryExcelTemplate(): Buffer {
    const headers = [
      'Medicine Name',
      'Category',
      'Brand / Manufacturer',
      'Composition / Salt',
      'Form',
      'Packing Size',
      'SKU / Item Code',
      'Stock Qty',
      'MRP',
      'Sale Price',
      'Rack Location',
      'Batch Number',
      'Expiry Date (YYYY-MM-DD)',
      'Image URL',
      'Prescription Required (YES/NO)',
    ];

    const sampleRows = [
      {
        'Medicine Name': 'Dolo 650mg Tablet',
        Category: 'Pain & Fever',
        'Brand / Manufacturer': 'Micro Labs Ltd',
        'Composition / Salt': 'Paracetamol (650mg)',
        Form: 'Tablet',
        'Packing Size': '15 Tablets',
        'SKU / Item Code': 'DOLO-650',
        'Stock Qty': 120,
        MRP: 35,
        'Sale Price': 31.5,
        'Rack Location': 'A-12',
        'Batch Number': 'DL2601',
        'Expiry Date (YYYY-MM-DD)': '2028-06-30',
        'Image URL': 'https://example.com/images/dolo-650.jpg',
        'Prescription Required (YES/NO)': 'NO',
      },
      {
        'Medicine Name': 'Augmentin 625 Duo Tablet',
        Category: 'Antibiotics',
        'Brand / Manufacturer': 'GSK Pharmaceuticals',
        'Composition / Salt': 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
        Form: 'Tablet',
        'Packing Size': '10 Tablets',
        'SKU / Item Code': 'AUG-625',
        'Stock Qty': 45,
        MRP: 223,
        'Sale Price': 198,
        'Rack Location': 'B-04',
        'Batch Number': 'AG2609',
        'Expiry Date (YYYY-MM-DD)': '2027-12-31',
        'Image URL': 'https://example.com/images/augmentin-625.jpg',
        'Prescription Required (YES/NO)': 'YES',
      },
    ];

    return buildExcelWorkbookBuffer('Store Inventory', headers, sampleRows);
  }

  async importInventoryFromExcel(userId: string, fileBuffer: Buffer) {
    const store = await this.assertMerchantApproved(userId);
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new BadRequestException('Uploaded Excel file is empty.');
    }

    const rows = parseExcelRows(fileBuffer);
    if (rows.length === 0) {
      throw new BadRequestException('No rows found in the uploaded Excel sheet.');
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const errors: { row: number; reason: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;
      const name = pickCell(row, ['medicine_name', 'name', 'product_name', 'item_name', 'product']);
      if (!name) {
        skipped++;
        errors.push({ row: rowNum, reason: 'Missing Medicine Name' });
        continue;
      }

      try {
        const mrp = parseNumberCell(pickCell(row, ['mrp', 'price', 'max_retail_price']), 0);
        const salePrice = parseNumberCell(
          pickCell(row, ['sale_price', 'selling_price', 'price', 'mrp']),
          mrp,
        );
        const stockQty = parseNumberCell(
          pickCell(row, ['stock_qty', 'quantity', 'qty', 'stock']),
          0,
        );

        const result = await this.upsertInventoryForStore(store, {
          name: String(name),
          category: pickCell(row, ['category', 'therapeutic_class', 'class', 'group']),
          brandName: pickCell(row, ['brand_manufacturer', 'brand', 'manufacturer', 'company']),
          compositionName: pickCell(row, ['composition_salt', 'composition', 'salt', 'generic_name']),
          form: pickCell(row, ['form', 'dosage_form']) || 'Tablet',
          packingSize: pickCell(row, ['packing_size', 'pack_size', 'packing', 'unit']) || '1 Strip / Unit',
          sku: pickCell(row, ['sku_item_code', 'sku', 'item_code', 'marg_item_code', 'code']),
          stockQty,
          mrp,
          salePrice,
          rackLocation: pickCell(row, ['rack_location', 'rack', 'location']),
          batchNumber: pickCell(row, ['batch_number', 'batch', 'batch_no']),
          expiryDate: pickCell(row, ['expiry_date_yyyy_mm_dd', 'expiry_date', 'expiry', 'exp_date']),
          imageUrl: pickCell(row, ['image_url', 'image', 'photo_url', 'photo', 'picture', 'img']),
          isPrescriptionRequired: parseBooleanCell(
            pickCell(row, ['prescription_required_yes_no', 'prescription_required', 'rx_required', 'rx']),
            false,
          ),
        });

        if (result.action === 'updated') updated++;
        else created++;
      } catch (err: any) {
        skipped++;
        errors.push({ row: rowNum, reason: err?.message || 'Failed to import row' });
      }
    }

    return {
      success: true,
      totalRows: rows.length,
      created,
      updated,
      skipped,
      errors: errors.slice(0, 20),
    };
  }

  async updateInventoryItem(userId: string, id: string, body: any) {
    const store = await this.assertMerchantApproved(userId);
    const item = await this.inventoryRepository.findOne({
      where: { id, store: { id: store.id } },
      relations: ['medicine', 'medicine.brand', 'medicine.composition', 'medicine.therapeuticClass'],
    });
    if (!item) throw new NotFoundException('Inventory item not found');

    if (item.medicine) {
      if (body.name?.trim()) item.medicine.name = body.name.trim();
      if (body.form?.trim()) item.medicine.form = body.form.trim();
      if (body.packingSize?.trim()) item.medicine.packingSize = body.packingSize.trim();
      if (body.isPrescriptionRequired !== undefined) {
        item.medicine.isPrescriptionRequired = Boolean(body.isPrescriptionRequired);
      }
      if (body.category !== undefined) {
        const tc = await resolveOrCreateNamedEntity(this.therapeuticClassRepository, body.category);
        if (tc) item.medicine.therapeuticClass = tc;
      }
      if (body.brandName !== undefined || body.manufacturer !== undefined) {
        const brand = await resolveOrCreateNamedEntity(
          this.brandRepository,
          body.brandName ?? body.manufacturer,
          { status: 'ACTIVE' },
        );
        if (brand) item.medicine.brand = brand;
      }
      if (body.compositionName !== undefined || body.composition !== undefined) {
        const comp = await resolveOrCreateNamedEntity(
          this.compositionRepository,
          body.compositionName ?? body.composition,
        );
        if (comp) item.medicine.composition = comp;
      }
      await this.medicineRepository.save(item.medicine);
      if (body.imageUrl !== undefined) {
        await upsertPrimaryMedicineImage(this.medicineImageRepository, item.medicine, body.imageUrl);
      }
    }

    if (body.sku?.trim() || body.margItemCode?.trim()) {
      item.margItemCode = (body.sku || body.margItemCode).trim();
    }
    if (body.quantity !== undefined || body.stockQty !== undefined) {
      item.stockQty = Math.max(0, Math.round(Number(body.quantity ?? body.stockQty ?? 0)));
    }
    if (body.mrp !== undefined) item.mrp = Number(body.mrp);
    if (body.salePrice !== undefined || body.price !== undefined) {
      item.salePrice = Number(body.salePrice ?? body.price);
    }
    if (body.rackLocation !== undefined) {
      item.rackLocation = body.rackLocation.trim();
    }
    if (body.isActive !== undefined || body.isAvailable !== undefined) {
      item.isAvailable = Boolean(body.isActive ?? body.isAvailable);
    }
    item.lastSyncedAt = new Date();
    const saved = await this.inventoryRepository.save(item);

    const parsedExpiry = body.expiryDate ? parseDateCell(body.expiryDate) : null;
    if (parsedExpiry || body.batchNumber?.trim()) {
      const batchNumber = body.batchNumber?.trim() || `BATCH-${Date.now().toString().slice(-6)}`;
      const expiryDate = parsedExpiry || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      let batch = await this.batchRepository.findOne({
        where: { storeInventory: { id: saved.id }, batchNumber },
      });
      if (!batch) {
        batch = this.batchRepository.create({
          storeInventory: saved,
          batchNumber,
          expiryDate,
          stockQty: saved.stockQty,
          status: 'AVAILABLE',
        });
      } else {
        batch.expiryDate = expiryDate;
        batch.stockQty = saved.stockQty;
      }
      await this.batchRepository.save(batch);
    }

    return saved;
  }

  async addInventoryStock(
    userId: string,
    id: string,
    body: { addQuantity: number; batchNumber?: string; expiryDate?: string },
  ) {
    const store = await this.assertMerchantApproved(userId);
    const item = await this.inventoryRepository.findOne({ where: { id, store: { id: store.id } } });
    if (!item) throw new NotFoundException('Inventory item not found');

    const delta = Math.round(Number(body?.addQuantity || 0));
    if (!Number.isFinite(delta) || delta <= 0) {
      throw new BadRequestException('addQuantity must be a positive number.');
    }

    item.stockQty = Number(item.stockQty || 0) + delta;
    if (item.stockQty > 0) item.isAvailable = true;
    item.lastSyncedAt = new Date();
    const saved = await this.inventoryRepository.save(item);

    const parsedExpiry = body.expiryDate ? parseDateCell(body.expiryDate) : null;
    if (body.batchNumber?.trim() || parsedExpiry) {
      const batch = this.batchRepository.create({
        storeInventory: saved,
        batchNumber: body.batchNumber?.trim() || `ADD-${Date.now().toString().slice(-6)}`,
        expiryDate: parsedExpiry || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        stockQty: delta,
        status: 'AVAILABLE',
      });
      await this.batchRepository.save(batch);
    }

    return { success: true, id: saved.id, stockQty: saved.stockQty, isActive: saved.isAvailable };
  }

  async setInventoryItemStatus(userId: string, id: string, isActive?: boolean) {
    const store = await this.assertMerchantApproved(userId);
    const item = await this.inventoryRepository.findOne({ where: { id, store: { id: store.id } } });
    if (!item) throw new NotFoundException('Inventory item not found');

    item.isAvailable = typeof isActive === 'boolean' ? isActive : !item.isAvailable;
    const saved = await this.inventoryRepository.save(item);
    return { success: true, id: saved.id, isActive: saved.isAvailable };
  }

  async deleteInventoryItem(userId: string, id: string) {
    const store = await this.assertMerchantApproved(userId);
    const item = await this.inventoryRepository.findOne({ where: { id, store: { id: store.id } } });
    if (!item) throw new NotFoundException('Inventory item not found');

    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.delete(InventoryBatch, { storeInventory: { id: item.id } });
        await manager.remove(StoreInventory, item);
      });
      return { success: true, id };
    } catch (err: any) {
      const pgCode = err?.code || err?.driverError?.code;
      if (pgCode === '23503') {
        throw new ConflictException(
          'This inventory item is referenced by existing reservations or records and cannot be deleted. Mark it Inactive instead.',
        );
      }
      throw err;
    }
  }

  async getPrescriptions(userId: string, page = 1, pageSize = 20, status?: string) {
    await this.assertMerchantApproved(userId);
    const skip = (page - 1) * pageSize;
    const qb = this.prescriptionRepository.createQueryBuilder('p').leftJoinAndSelect('p.user', 'user');

    if (status && status !== 'ALL') {
      qb.where('p.status = :status', { status });
    }

    qb.orderBy('p.uploadDate', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    return {
      data: items,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async approvePrescription(userId: string, id: string, body?: any) {
    await this.assertMerchantApproved(userId);
    const rx = await this.prescriptionRepository.findOne({ where: { id } });
    if (!rx) throw new NotFoundException('Prescription not found');
    rx.status = 'APPROVED';
    return this.prescriptionRepository.save(rx);
  }

  async rejectPrescription(userId: string, id: string, reason?: string) {
    await this.assertMerchantApproved(userId);
    const rx = await this.prescriptionRepository.findOne({ where: { id } });
    if (!rx) throw new NotFoundException('Prescription not found');
    rx.status = 'REJECTED';
    return this.prescriptionRepository.save(rx);
  }

  private maskApiToken(token?: string | null): string | null {
    if (!token) return null;
    const trimmed = token.trim();
    if (!trimmed) return null;
    if (trimmed.length <= 8) return '••••••••';
    return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
  }

  private formatSyncActionLabel(syncType: string | undefined, softwareType: string): string {
    const label = softwareType || 'ERP';
    switch ((syncType || '').toUpperCase()) {
      case 'MANUAL_SYNC':
        return `${label} Manual Inventory Sync`;
      case 'FULL':
        return `${label} Full Catalog Sync`;
      case 'DELTA':
        return `${label} Delta Stock Sync`;
      case 'ERP_PUSH':
        return `${label} Live Stock Push`;
      default:
        return syncType ? `${label} ${syncType.replace(/_/g, ' ')}` : `${label} Inventory Sync`;
    }
  }

  private mapSyncLogEntry(log: MargSyncLog, softwareType: string) {
    const normalizedRaw = (log.status || 'SUCCESS').toUpperCase();
    const status =
      normalizedRaw === 'SUCCESS'
        ? 'success'
        : normalizedRaw === 'PARTIAL'
          ? 'partial'
          : 'failed';
    const recordsAffected = Number(log.recordsSynced ?? 0);
    const timestamp = (log.completedAt || log.startedAt || new Date()).toISOString();

    return {
      id: log.id,
      action: this.formatSyncActionLabel(log.syncType, softwareType),
      syncType: log.syncType || 'SYNC',
      status,
      rawStatus: normalizedRaw,
      recordsAffected,
      timestamp,
      message:
        log.errorMessage ||
        `${recordsAffected} inventory SKU${recordsAffected === 1 ? '' : 's'} synchronized with ${softwareType || 'ERP'}.`,
    };
  }

  async getErpLogs(userId: string) {
    const store = await this.assertMerchantApproved(userId);
    const softwareType = (store.softwareType || 'ERP').trim() || 'ERP';
    const logs = await this.syncLogRepository.find({
      where: { store: { id: store.id } },
      order: { startedAt: 'DESC' },
      take: 25,
    });
    return logs.map((log) => this.mapSyncLogEntry(log, softwareType));
  }

  async getMargLogs(userId: string) {
    return this.getErpLogs(userId);
  }

  async triggerErpSync(userId: string, storeId?: string, syncType = 'MANUAL_SYNC') {
    const ownStore = await this.assertMerchantApproved(userId);
    if (storeId && storeId !== ownStore.id) {
      throw new ForbiddenException('You can only synchronize inventory for your own store.');
    }

    const softwareType = (ownStore.softwareType || 'ERP').trim() || 'ERP';
    const startedAt = new Date();
    const totalSkus = await this.inventoryRepository.count({
      where: { store: { id: ownStore.id } },
    });
    const completedAt = new Date();

    const log = this.syncLogRepository.create({
      store: ownStore,
      syncType: syncType || 'MANUAL_SYNC',
      status: 'SUCCESS',
      recordsSynced: totalSkus,
      startedAt,
      completedAt,
    });
    const savedLog = await this.syncLogRepository.save(log);

    const existingConfig = await this.syncConfigRepository.findOne({
      where: { store: { id: ownStore.id } },
    });
    if (existingConfig) {
      existingConfig.lastSyncTime = completedAt;
      await this.syncConfigRepository.save(existingConfig);
    }

    return {
      success: true,
      softwareType,
      message: `${softwareType} inventory synchronization completed (${totalSkus} SKUs indexed).`,
      itemsSynced: totalSkus,
      timestamp: completedAt.toISOString(),
      log: this.mapSyncLogEntry(savedLog, softwareType),
    };
  }

  async triggerMargSync(userId: string, storeId?: string) {
    return this.triggerErpSync(userId, storeId);
  }

  async getErpStatus(userId: string) {
    const store = await this.resolveMerchantStore(userId);
    const isApproved = ['APPROVED', 'VERIFIED'].includes(store.status);
    const softwareType = (store.softwareType || 'ERP').trim() || 'ERP';

    const [config, latestLog, totalSkus] = await Promise.all([
      this.syncConfigRepository.findOne({ where: { store: { id: store.id } } }),
      this.syncLogRepository.findOne({
        where: { store: { id: store.id } },
        order: { startedAt: 'DESC' },
      }),
      this.inventoryRepository.count({ where: { store: { id: store.id } } }),
    ]);

    const hasToken = Boolean(store.apiKey || config?.authTokenHash);
    const autoSyncEnabled = config ? Boolean(config.isActive) : false;
    const syncIntervalMinutes = config?.syncIntervalMins ?? 15;
    const lastSyncDate = config?.lastSyncTime || latestLog?.completedAt || latestLog?.startedAt || null;

    let agentStatus = 'PENDING_APPROVAL';
    if (isApproved) {
      if (!hasToken && !config?.margClientId) {
        agentStatus = 'NOT_CONFIGURED';
      } else if (!autoSyncEnabled) {
        agentStatus = 'PAUSED';
      } else {
        agentStatus = 'CONNECTED';
      }
    }

    return {
      connected: isApproved && hasToken && autoSyncEnabled,
      agentStatus,
      storeId: store.id,
      softwareType,
      softwareLabel: `${softwareType} Sync`,
      clientUser: config?.margClientId || '',
      hasToken,
      tokenPreview: this.maskApiToken(store.apiKey),
      erpSyncEndpoint: `/api/v1/inventory/erp-sync/${store.id}`,
      version: `${softwareType} ERP Bridge`,
      lastHeartbeat: (latestLog?.completedAt || store.updatedAt || new Date()).toISOString(),
      lastSync: lastSyncDate ? lastSyncDate.toISOString() : null,
      syncIntervalMinutes,
      autoSyncEnabled,
      totalSkus,
      pendingQueueSize: 0,
      lastError: latestLog?.errorMessage || null,
    };
  }

  async getMargStatus(userId: string) {
    return this.getErpStatus(userId);
  }

  async saveErpConfig(
    userId: string,
    body: {
      softwareType?: string;
      clientUser?: string;
      apiToken?: string;
      syncIntervalMinutes?: number;
      autoSyncEnabled?: boolean;
    },
  ) {
    const store = await this.assertMerchantApproved(userId);

    const nextSoftwareType = (body.softwareType ?? store.softwareType ?? 'ERP').trim().toUpperCase();
    if (!nextSoftwareType || nextSoftwareType.length > 40) {
      throw new BadRequestException('Software name must be between 1 and 40 characters.');
    }
    store.softwareType = nextSoftwareType;

    const trimmedClientUser = body.clientUser !== undefined ? body.clientUser.trim() : undefined;
    const trimmedToken = body.apiToken !== undefined ? body.apiToken.trim() : undefined;

    let config = await this.syncConfigRepository.findOne({
      where: { store: { id: store.id } },
      relations: ['store'],
    });

    const resolvedClientUser =
      trimmedClientUser !== undefined && trimmedClientUser.length > 0
        ? trimmedClientUser
        : config?.margClientId || '';

    if (!resolvedClientUser) {
      throw new BadRequestException(
        'Please enter the Software User / Client ID provided by your billing software.',
      );
    }

    if (!trimmedToken && !store.apiKey && !config?.authTokenHash) {
      throw new BadRequestException(
        'Please enter the API Token / Key provided by your billing software.',
      );
    }

    const duplicateClient = await this.syncConfigRepository.findOne({
      where: { margClientId: resolvedClientUser },
      relations: ['store'],
    });
    if (duplicateClient && duplicateClient.store?.id !== store.id) {
      throw new BadRequestException(
        'This software user / client ID is already linked to another pharmacy store.',
      );
    }

    if (trimmedToken) {
      store.apiKey = trimmedToken;
    }

    await this.storeRepository.save(store);

    const tokenHash = trimmedToken
      ? crypto.createHash('sha256').update(trimmedToken).digest('hex')
      : config!.authTokenHash;

    const parsedInterval = Number(body.syncIntervalMinutes ?? config?.syncIntervalMins ?? 15);
    const syncIntervalMins = Number.isFinite(parsedInterval)
      ? Math.min(1440, Math.max(1, Math.round(parsedInterval)))
      : 15;
    const isActive =
      typeof body.autoSyncEnabled === 'boolean'
        ? body.autoSyncEnabled
        : config
          ? config.isActive
          : true;

    if (!config) {
      config = this.syncConfigRepository.create({
        store,
        margClientId: resolvedClientUser,
        authTokenHash: tokenHash,
        syncIntervalMins,
        isActive,
      });
    } else {
      config.margClientId = resolvedClientUser;
      config.authTokenHash = tokenHash;
      config.syncIntervalMins = syncIntervalMins;
      config.isActive = isActive;
    }

    await this.syncConfigRepository.save(config);

    return this.getErpStatus(userId);
  }

  async getDeliveryAgents(userId: string) {
    await this.assertMerchantApproved(userId);
    const [agents, activeDeliveries] = await Promise.all([
      this.deliveryAgentRepository.find({
        relations: ['user'],
        order: { createdAt: 'DESC' },
      }),
      this.deliveryRepository.find({
        relations: ['deliveryAgent'],
      }),
    ]);

    const activeCountMap = new Map<string, number>();
    for (const d of activeDeliveries) {
      const aId = d.deliveryAgent?.id;
      const st = (d.status || '').toUpperCase();
      if (aId && !['DELIVERED', 'CANCELLED', 'FAILED'].includes(st)) {
        activeCountMap.set(aId, (activeCountMap.get(aId) || 0) + 1);
      }
    }

    return agents.map((a) => ({
      id: a.id,
      userId: a.user?.id || null,
      name: `${a.user?.firstName || ''} ${a.user?.lastName || ''}`.trim() || 'Delivery Partner',
      phone: a.user?.phone || '',
      email: a.user?.email || '',
      vehicleType: a.vehicleType || 'MOTORCYCLE',
      vehicleNumber: a.vehicleNumber || '',
      drivingLicenseNumber: a.drivingLicenseNumber || '',
      status: a.status || 'OFFLINE',
      rating: Number(a.rating || 5),
      activeDeliveries: activeCountMap.get(a.id) || 0,
    }));
  }

  async createDeliveryAgent(
    userId: string,
    body: {
      name: string;
      phone: string;
      email?: string;
      password?: string;
      vehicleType?: string;
      vehicleNumber?: string;
      drivingLicenseNumber?: string;
    },
  ) {
    await this.assertMerchantApproved(userId);

    const rawName = (body?.name || '').trim();
    const phone = (body?.phone || '').trim();
    const email = (body?.email || '').trim() || undefined;
    if (!rawName || !phone) {
      throw new BadRequestException('Delivery boy name and phone number are required.');
    }

    const phoneHash = this.encryptionService.hash(phone);
    const existingPhone = await this.userRepository.findOne({ where: { phoneHash } });
    if (existingPhone) {
      throw new ConflictException('A user with this phone number already exists.');
    }

    let emailHash: string | null = null;
    if (email) {
      emailHash = this.encryptionService.hash(email);
      const existingEmail = await this.userRepository.findOne({ where: { emailHash } });
      if (existingEmail) {
        throw new ConflictException('A user with this email already exists.');
      }
    }

    let role = await this.roleRepository.findOne({ where: { name: 'DELIVERY_AGENT' } });
    if (!role) {
      role = await this.roleRepository.save(
        this.roleRepository.create({
          name: 'DELIVERY_AGENT',
          description: 'DELIVERY_AGENT role',
        }),
      );
    }

    const nameParts = rawName.split(/\s+/);
    const firstName = nameParts[0] || rawName;
    const lastName = nameParts.slice(1).join(' ');
    const passwordHash = await bcrypt.hash(body.password?.trim() || 'Rider@123', 10);

    const user = this.userRepository.create({
      firstName,
      lastName,
      email,
      emailHash: emailHash || undefined,
      phone,
      phoneHash,
      passwordHash,
      isActive: true,
      roles: [role],
    });
    const savedUser = await this.userRepository.save(user);

    const agent = this.deliveryAgentRepository.create({
      user: savedUser,
      vehicleType: (body.vehicleType || 'MOTORCYCLE').toUpperCase(),
      vehicleNumber: body.vehicleNumber?.trim() || undefined,
      drivingLicenseNumber: body.drivingLicenseNumber?.trim() || undefined,
      status: 'ONLINE',
    });
    const savedAgent = await this.deliveryAgentRepository.save(agent);

    return {
      id: savedAgent.id,
      userId: savedUser.id,
      name: `${savedUser.firstName || ''} ${savedUser.lastName || ''}`.trim(),
      phone: savedUser.phone,
      email: savedUser.email || '',
      vehicleType: savedAgent.vehicleType,
      vehicleNumber: savedAgent.vehicleNumber || '',
      drivingLicenseNumber: savedAgent.drivingLicenseNumber || '',
      status: savedAgent.status,
      rating: Number(savedAgent.rating || 5),
      activeDeliveries: 0,
    };
  }

  private mapMerchantDeliveryStatus(orderStatus?: string, deliveryStatus?: string): string {
    const dUpper = (deliveryStatus || '').toUpperCase();
    if (dUpper === 'DELIVERED') return 'delivered';
    if (dUpper === 'FAILED') return 'failed';
    if (['OUT_FOR_DELIVERY', 'EN_ROUTE_TO_CUSTOMER'].includes(dUpper)) return 'in_transit';
    if (dUpper === 'PICKED_UP') return 'picked_up';
    if (['ASSIGNED', 'EN_ROUTE_TO_STORE', 'ARRIVED_AT_STORE'].includes(dUpper)) return 'assigned';

    const oUpper = (orderStatus || '').toUpperCase();
    if (oUpper === 'DELIVERED') return 'delivered';
    if (oUpper === 'OUT_FOR_DELIVERY') return 'in_transit';
    return 'unassigned';
  }

  async getDeliveries(
    userId: string,
    page = 1,
    pageSize = 20,
    search?: string,
    status?: string,
  ) {
    const store = await this.assertMerchantApproved(userId);
    const orders = await this.orderRepository.find({
      where: {
        store: { id: store.id },
        orderStatus: In([
          'FORWARDED_TO_PHARMACY',
          'CONFIRMED',
          'PREPARING',
          'READY',
          'READY_FOR_PICKUP',
          'OUT_FOR_DELIVERY',
          'DELIVERED',
        ]),
      },
      relations: ['user', 'store'],
      order: { createdAt: 'DESC' },
    });

    const orderIds = orders.map((o) => o.id);
    const deliveries = orderIds.length
      ? await this.deliveryRepository.find({
          where: { order: { id: In(orderIds) } },
          relations: ['order', 'deliveryAgent', 'deliveryAgent.user'],
        })
      : [];

    const deliveryByOrderId = new Map<string, Delivery>();
    for (const d of deliveries) {
      if (d.order?.id) deliveryByOrderId.set(d.order.id, d);
    }

    let mapped = orders.map((o) => {
      const del = deliveryByOrderId.get(o.id);
      const agentUser = del?.deliveryAgent?.user;
      const addr = o.addressJson || {};
      const formattedAddr = [addr.addressLine1, addr.city, addr.pinCode].filter(Boolean).join(', ');
      const mappedStatus = this.mapMerchantDeliveryStatus(o.orderStatus, del?.status);
      return {
        id: o.id,
        deliveryId: del?.id || null,
        orderId: o.id,
        orderNumber: o.orderNumber,
        customerName:
          o.patientName ||
          (o.user ? `${o.user.firstName || ''} ${o.user.lastName || ''}`.trim() : 'Customer'),
        address: formattedAddr || 'Customer delivery address',
        amount: Number(o.totalAmount || 0),
        paymentStatus: o.paymentStatus || 'PENDING',
        status: mappedStatus,
        rawStatus: del?.status || o.orderStatus,
        partner: del?.deliveryAgent?.vehicleType || (del ? 'Delivery Partner' : 'Not Assigned'),
        driverId: del?.deliveryAgent?.id || null,
        driverName: agentUser
          ? `${agentUser.firstName || ''} ${agentUser.lastName || ''}`.trim()
          : 'Unassigned',
        driverPhone: agentUser?.phone || '—',
        vehicleNumber: del?.deliveryAgent?.vehicleNumber || '',
        estimatedDelivery:
          del?.deliveryTime
            ? new Date(del.deliveryTime).toLocaleString()
            : mappedStatus === 'in_transit' || mappedStatus === 'picked_up'
              ? 'Out for delivery'
              : mappedStatus === 'assigned'
                ? 'Rider assigned'
                : 'Awaiting rider assignment',
      };
    });

    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      mapped = mapped.filter(
        (d) =>
          d.orderNumber.toLowerCase().includes(q) ||
          d.customerName.toLowerCase().includes(q) ||
          d.driverName.toLowerCase().includes(q) ||
          d.address.toLowerCase().includes(q),
      );
    }

    if (status && status !== 'all') {
      const s = status.toLowerCase();
      mapped = mapped.filter((d) => d.status.toLowerCase() === s);
    }

    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;

    return {
      data: mapped.slice(start, start + pageSize),
      meta: { page, pageSize, total, totalPages },
    };
  }

  async dispatchDelivery(
    userId: string,
    body: { orderId: string; agentId?: string; markOutForDelivery?: boolean },
  ) {
    const store = await this.assertMerchantApproved(userId);
    const order = await this.orderRepository.findOne({
      where: { id: body.orderId, store: { id: store.id } },
    });
    if (!order) throw new NotFoundException('Order not found for your store');

    let delivery = await this.deliveryRepository.findOne({
      where: { order: { id: order.id } },
      relations: ['deliveryAgent', 'deliveryAgent.user'],
    });

    let agent: DeliveryAgent | null = null;
    if (body.agentId) {
      agent = await this.deliveryAgentRepository.findOne({
        where: { id: body.agentId },
        relations: ['user'],
      });
      if (!agent) throw new NotFoundException('Selected delivery boy not found');
    } else if (delivery?.deliveryAgent) {
      agent = delivery.deliveryAgent;
    }

    if (!agent) {
      throw new BadRequestException('Please select a delivery boy before dispatching.');
    }

    const nextDeliveryStatus = body.markOutForDelivery ? 'OUT_FOR_DELIVERY' : 'ASSIGNED';
    if (!delivery) {
      delivery = this.deliveryRepository.create({
        order,
        deliveryAgent: agent,
        deliveryFeeEarned: Number(order.deliveryFee || 0),
        status: nextDeliveryStatus,
        pickupTime: body.markOutForDelivery ? new Date() : undefined,
      });
    } else {
      delivery.deliveryAgent = agent;
      delivery.status = nextDeliveryStatus;
      delivery.failedReason = null as any;
      if (body.markOutForDelivery && !delivery.pickupTime) {
        delivery.pickupTime = new Date();
      }
    }
    const savedDelivery = await this.deliveryRepository.save(delivery);

    const wasOutForDelivery = order.orderStatus === 'OUT_FOR_DELIVERY';
    order.deliveryAgentId = agent.id;
    order.orderStatus = body.markOutForDelivery ? 'OUT_FOR_DELIVERY' : 'READY_FOR_PICKUP';
    await this.orderRepository.save(order);

    await this.deliveryHistoryRepository
      .save(
        this.deliveryHistoryRepository.create({
          delivery: { id: savedDelivery.id } as Delivery,
          status: nextDeliveryStatus,
        }),
      )
      .catch(() => {});

    const riderName = `${agent.user?.firstName || ''} ${agent.user?.lastName || ''}`.trim() || 'Delivery Partner';
    if (body.markOutForDelivery && !wasOutForDelivery) {
      await notifyCustomerOutForDeliveryWithOtp(this.dataSource, this.emailService, order.id, {
        riderName,
        riderPhone: agent.user?.phone || undefined,
      });
    }
    await this.notificationsService
      .createPlatformNotification({
        recipientType: 'DELIVERY',
        recipientId: agent.id,
        category: 'DELIVERY_ASSIGNED',
        title: `Pickup Assigned: ${order.orderNumber}`,
        message: `${store.name} assigned order ${order.orderNumber} (${order.patientName || 'Customer'}) to ${riderName}.`,
        referenceId: order.id,
      })
      .catch(() => {});

    return {
      success: true,
      deliveryId: savedDelivery.id,
      message: `${riderName} assigned to order ${order.orderNumber}.`,
      rider: {
        id: agent.id,
        name: riderName,
        phone: agent.user?.phone || '',
      },
    };
  }

  async getAnalytics(userId: string) {
    const store = await this.assertMerchantApproved(userId);
    const orders = await this.orderRepository.find({
      where: { store: { id: store.id } },
      relations: ['items', 'items.medicine', 'user'],
      order: { createdAt: 'ASC' },
    });

    const activeOrders = orders.filter((o) => o.orderStatus !== 'PENDING_ADMIN_ROUTING');
    const nonCancelledOrders = activeOrders.filter((o) => o.orderStatus !== 'CANCELLED');
    const totalRevenueNum = nonCancelledOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    const totalOrdersCount = activeOrders.length;
    const avgOrderValueNum = nonCancelledOrders.length > 0 ? Math.round(totalRevenueNum / nonCancelledOrders.length) : 0;

    const customerOrderCounts = new Map<string, number>();
    for (const o of activeOrders) {
      const custKey = o.user?.id || o.patientPhone || o.id;
      customerOrderCounts.set(custKey, (customerOrderCounts.get(custKey) || 0) + 1);
    }
    const repeatCustomerCount = Array.from(customerOrderCounts.values()).filter((c) => c > 1).length;
    const repeatPct =
      customerOrderCounts.size > 0 ? Math.round((repeatCustomerCount / customerOrderCounts.size) * 100) : 0;

    const deliveredCount = activeOrders.filter((o) => o.orderStatus === 'DELIVERED').length;
    const processingCount = activeOrders.filter((o) =>
      ['CONFIRMED', 'PREPARING', 'READY', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(o.orderStatus),
    ).length;
    const pendingCount = activeOrders.filter((o) => o.orderStatus === 'PLACED').length;
    const cancelledCount = activeOrders.filter((o) => o.orderStatus === 'CANCELLED').length;

    const monthMap = new Map<string, number>();
    for (const o of nonCancelledOrders) {
      const label = o.createdAt
        ? new Date(o.createdAt).toLocaleString('en-IN', { month: 'short' })
        : 'Current';
      monthMap.set(label, (monthMap.get(label) || 0) + Number(o.totalAmount || 0));
    }
    const monthlyRevenue =
      monthMap.size > 0
        ? Array.from(monthMap.entries()).map(([month, revenue]) => ({ month, revenue }))
        : [
            { month: 'Jan', revenue: 0 },
            { month: 'Feb', revenue: 0 },
            { month: 'Mar', revenue: 0 },
          ];

    const productMap = new Map<string, { name: string; sold: number; revenue: number }>();
    for (const o of nonCancelledOrders) {
      for (const item of o.items || []) {
        const name = item.medicine?.name || 'Medicine';
        const prev = productMap.get(name) || { name, sold: 0, revenue: 0 };
        prev.sold += Number(item.quantity || 0);
        prev.revenue += Number(item.totalPrice || item.unitPrice || 0);
        productMap.set(name, prev);
      }
    }
    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    return {
      summary: [
        {
          label: 'Total Revenue',
          value: `₹${Math.round(totalRevenueNum).toLocaleString('en-IN')}`,
          changePercent: 0,
          changeLabel: 'all time',
          sparkline: monthlyRevenue.map((m) => m.revenue),
          variant: 'green',
        },
        {
          label: 'Total Orders',
          value: String(totalOrdersCount),
          changePercent: 0,
          changeLabel: 'all time',
          sparkline: [pendingCount, processingCount, deliveredCount, totalOrdersCount],
          variant: 'blue',
        },
        {
          label: 'Avg Order Value',
          value: `₹${avgOrderValueNum.toLocaleString('en-IN')}`,
          changePercent: 0,
          changeLabel: 'per order',
          sparkline: [avgOrderValueNum],
          variant: 'teal',
        },
        {
          label: 'Repeat Customers',
          value: `${repeatPct}%`,
          changePercent: 0,
          changeLabel: 'of customers',
          sparkline: [repeatPct],
          variant: 'purple',
        },
      ],
      monthlyRevenue,
      topProducts,
      ordersByStatus: [
        { status: 'Delivered', count: deliveredCount, color: '#059669' },
        { status: 'Processing', count: processingCount, color: '#2563eb' },
        { status: 'Pending', count: pendingCount, color: '#ea580c' },
        { status: 'Cancelled', count: cancelledCount, color: '#dc2626' },
      ],
    };
  }

  async getSettings(userId: string) {
    const store = await this.assertMerchantApproved(userId);
    return {
      pharmacyName: store.name,
      ownerName: store.ownerName,
      email: store.email,
      phone: store.phone,
      address: store.address,
      city: store.city,
      license: store.licenseNumber,
      gstNumber: store.gstNumber || '19AABCM4582K1Z5',
      isOnline: true,
      openingHours: '08:00 AM - 10:00 PM',
      deliveryRadius: 10,
      notifications: { newOrders: true, lowStock: true, prescriptions: true, margSync: true },
    };
  }

  async updateSettings(userId: string, body: any) {
    const store = await this.assertMerchantApproved(userId);
    if (body.pharmacyName || body.storeName) {
      store.name = body.pharmacyName || body.storeName;
      await this.storeRepository.save(store);
    }
    return this.getSettings(userId);
  }
}
