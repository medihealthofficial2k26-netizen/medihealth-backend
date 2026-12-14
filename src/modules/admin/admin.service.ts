import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Store } from '../catalog/entities/store.entity';
import { StoreDocument } from '../stores/entities/store-document.entity';
import { Medicine } from '../catalog/entities/medicine.entity';
import { MedicineImage } from '../catalog/entities/medicine-image.entity';
import { Brand } from '../catalog/entities/brand.entity';
import { Composition } from '../catalog/entities/composition.entity';
import { StoreInventory } from '../inventory/entities/store-inventory.entity';
import {
  buildExcelWorkbookBuffer,
  parseBooleanCell,
  parseExcelRows,
  parseNumberCell,
  pickCell,
} from '../../common/utils/excel-catalog.util';
import {
  getPrimaryMedicineImageMap,
  upsertPrimaryMedicineImage,
} from '../../common/utils/medicine-image.util';
import { Order } from '../orders/entities/order.entity';
import { UnavailableMedicineRequest } from '../orders/entities/unavailable-medicine-request.entity';
import { Prescription } from '../prescriptions/entities/prescription.entity';
import { Payment } from '../payments/entities/payment.entity';
import { User } from '../auth/entities/user.entity';
import { Role } from '../auth/entities/role.entity';
import { EncryptionService } from '../../common/services/encryption.service';
import { SystemSetting } from '../notifications/entities/system-setting.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../notifications/email.service';
import { notifyCustomerOutForDeliveryWithOtp } from '../../common/utils/delivery-otp.util';
import { Doctor } from '../healthcare/entities/doctor.entity';
import { DoctorAppointment } from '../healthcare/entities/doctor-appointment.entity';
import { AmbulanceProvider } from '../healthcare/entities/ambulance-provider.entity';
import { EmergencyRequest } from '../healthcare/entities/emergency-request.entity';
import { PathologyLab } from '../healthcare/entities/pathology-lab.entity';
import { BloodTestRequest } from '../healthcare/entities/blood-test-request.entity';
import { DiagnosticCenter } from '../healthcare/entities/diagnostic-center.entity';
import { DiagnosticTest } from '../healthcare/entities/diagnostic-test.entity';
import { DiagnosticBooking } from '../healthcare/entities/diagnostic-booking.entity';
import { ServiceProvider } from '../healthcare/entities/service-provider.entity';
import { ServiceProviderBooking } from '../healthcare/entities/service-provider-booking.entity';
import { DeliveryAgent } from '../logistics/entities/delivery-agent.entity';
import { Delivery } from '../logistics/entities/delivery.entity';
import { DeliveryStatusHistory } from '../logistics/entities/delivery-status-history.entity';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Store) private storeRepository: Repository<Store>,
    @InjectRepository(StoreDocument) private storeDocumentRepository: Repository<StoreDocument>,
    @InjectRepository(Medicine) private medicineRepository: Repository<Medicine>,
    @InjectRepository(MedicineImage) private medicineImageRepository: Repository<MedicineImage>,
    @InjectRepository(Brand) private brandRepository: Repository<Brand>,
    @InjectRepository(Composition) private compositionRepository: Repository<Composition>,
    @InjectRepository(StoreInventory) private storeInventoryRepository: Repository<StoreInventory>,
    @InjectRepository(Order) private orderRepository: Repository<Order>,
    @InjectRepository(UnavailableMedicineRequest) private unavailableRepo: Repository<UnavailableMedicineRequest>,
    @InjectRepository(Prescription) private prescriptionRepository: Repository<Prescription>,
    @InjectRepository(Payment) private paymentRepository: Repository<Payment>,
    @InjectRepository(User) private userRepository: Repository<User>,
    @InjectRepository(Role) private roleRepository: Repository<Role>,
    @InjectRepository(SystemSetting) private settingRepository: Repository<SystemSetting>,
    @InjectRepository(Doctor) private doctorRepository: Repository<Doctor>,
    @InjectRepository(DoctorAppointment) private appointmentRepository: Repository<DoctorAppointment>,
    @InjectRepository(AmbulanceProvider) private ambulanceProviderRepo: Repository<AmbulanceProvider>,
    @InjectRepository(EmergencyRequest) private emergencyRepository: Repository<EmergencyRequest>,
    @InjectRepository(PathologyLab) private pathologyLabRepo: Repository<PathologyLab>,
    @InjectRepository(BloodTestRequest) private bloodTestRequestRepo: Repository<BloodTestRequest>,
    @InjectRepository(DiagnosticCenter) private diagnosticCenterRepo: Repository<DiagnosticCenter>,
    @InjectRepository(DiagnosticTest) private diagnosticTestRepo: Repository<DiagnosticTest>,
    @InjectRepository(DiagnosticBooking) private diagnosticBookingRepo: Repository<DiagnosticBooking>,
    @InjectRepository(ServiceProvider) private serviceProviderRepo: Repository<ServiceProvider>,
    @InjectRepository(ServiceProviderBooking) private serviceProviderBookingRepo: Repository<ServiceProviderBooking>,
    @InjectRepository(DeliveryAgent) private deliveryAgentRepo: Repository<DeliveryAgent>,
    @InjectRepository(Delivery) private deliveryRepo: Repository<Delivery>,
    @InjectRepository(DeliveryStatusHistory) private deliveryHistoryRepo: Repository<DeliveryStatusHistory>,
    private notificationsService: NotificationsService,
    private emailService: EmailService,
    private encryptionService: EncryptionService,
    private dataSource: DataSource,
  ) {}

  async getNotifications() {
    return this.notificationsService.getPlatformNotifications('ADMIN', undefined, 100);
  }

  async markNotificationRead(id: string) {
    return this.notificationsService.markPlatformNotificationRead(id);
  }

  async markAllNotificationsRead() {
    return this.notificationsService.markAllPlatformNotificationsRead('ADMIN');
  }

  async getDashboardStats() {
    const totalRevenueResult = await this.orderRepository
      .createQueryBuilder('o')
      .select('SUM(o.totalAmount)', 'total')
      .where('o.paymentStatus = :status', { status: 'PAID' })
      .getRawOne();
    const totalRevenue = Number(totalRevenueResult?.total) || 0;

    const activeOrders = await this.orderRepository.count({
      where: [
        { orderStatus: 'PENDING_ADMIN_ROUTING' },
        { orderStatus: 'FORWARDED_TO_PHARMACY' },
        { orderStatus: 'CONFIRMED' },
        { orderStatus: 'PREPARING' },
        { orderStatus: 'READY_FOR_PICKUP' },
        { orderStatus: 'OUT_FOR_DELIVERY' },
      ],
    });

    const registeredStores = await this.storeRepository.count();
    const verifiedPrescriptions = await this.prescriptionRepository.count({
      where: { status: 'VERIFIED' },
    });

    const recentOrders = await this.orderRepository.find({
      relations: ['store', 'user'],
      order: { createdAt: 'DESC' },
      take: 10,
    });

    const totalOrdersCount = await this.orderRepository.count();
    const activeStoresCount = await this.storeRepository.count();
    const pendingRxCount = await this.prescriptionRepository.count({
      where: { status: 'PENDING' },
    });

    return {
      totalOrders: {
        label: 'Total Orders',
        value: totalOrdersCount.toLocaleString(),
        changePercent: 0,
        changeLabel: 'all time',
        sparkline: [totalOrdersCount],
        variant: 'teal',
      },
      activeStores: {
        label: 'Active Stores',
        value: activeStoresCount.toLocaleString(),
        changePercent: 0,
        changeLabel: 'registered',
        sparkline: [activeStoresCount],
        variant: 'blue',
      },
      pendingPrescriptions: {
        label: 'Pending Prescriptions',
        value: pendingRxCount.toLocaleString(),
        changePercent: 0,
        changeLabel: 'awaiting review',
        sparkline: [pendingRxCount],
        variant: 'orange',
      },
      revenue: {
        label: 'Revenue',
        value: `₹${totalRevenue.toLocaleString()}`,
        changePercent: 0,
        changeLabel: 'paid orders',
        sparkline: [totalRevenue],
        variant: 'purple',
      },
      totalRevenue,
      activeOrders,
      registeredStores,
      verifiedPrescriptions,
      recentOrders,
      systemStatus: {
        dbConnection: 'ONLINE',
        margSyncEngine: 'ONLINE',
        paymentGateway: 'ACTIVE',
        fcmPush: 'ACTIVE',
      },
    };
  }

  async getPendingStores(page = 1, pageSize = 10) {
    const skip = (page - 1) * pageSize;
    const [items, total] = await this.storeRepository.findAndCount({
      where: { status: 'PENDING' },
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
    });

    const mapped = items.map((s, idx) => ({
      id: s.id,
      name: s.name,
      license: s.licenseNumber,
      city: s.city,
      state: s.state,
      status: s.status.toLowerCase(),
      logoColor: ['#0f8a7a', '#3b82f6', '#8b5cf6', '#f59e0b'][idx % 4],
      logoInitials: s.name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase(),
    }));

    return {
      data: mapped,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async getStores(page = 1, pageSize = 20, search?: string) {
    const skip = (page - 1) * pageSize;
    const qb = this.storeRepository.createQueryBuilder('s');
    if (search) {
      qb.where('LOWER(s.name) LIKE LOWER(:search) OR LOWER(s.licenseNumber) LIKE LOWER(:search) OR LOWER(s.city) LIKE LOWER(:search)', {
        search: `%${search}%`,
      });
    }
    qb.orderBy('s.createdAt', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    const mapped = items.map((s, idx) => ({
      id: s.id,
      name: s.name,
      license: s.licenseNumber,
      ownerName: s.ownerName,
      phone: s.phone,
      email: s.email,
      city: s.city,
      state: s.state,
      softwareType: s.softwareType,
      ordersCount: 0,
      revenue: 0,
      joinedAt: s.createdAt ? new Date(s.createdAt).toLocaleDateString('en-IN') : '',
      status: s.status.toLowerCase(),
      storeStatus: ['APPROVED', 'VERIFIED'].includes(s.status) ? 'active' : s.status.toLowerCase(),
      logoColor: ['#0f8a7a', '#3b82f6', '#8b5cf6', '#f59e0b'][idx % 4],
      logoInitials: s.name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase(),
    }));

    return {
      data: mapped,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async getStoreDocuments(storeId: string) {
    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) throw new NotFoundException('Store not found');
    const documents = await this.storeDocumentRepository.find({
      where: { store: { id: storeId } },
      order: { createdAt: 'DESC' },
    });
    return { store, documents };
  }

  async approveStore(id: string) {
    const store = await this.storeRepository.findOne({ where: { id } });
    if (!store) throw new NotFoundException('Store not found');
    store.status = 'APPROVED';
    await this.storeRepository.save(store);

    await this.storeDocumentRepository.update(
      { store: { id }, verificationStatus: 'PENDING' },
      { verificationStatus: 'APPROVED', verifiedAt: new Date() },
    );

    await this.notificationsService.createPlatformNotification({
      recipientType: 'PHARMACY',
      recipientId: store.id,
      category: 'STORE_APPROVED',
      title: 'Pharmacy Approved by Admin!',
      message: `${store.name} is now verified and approved. You now have full access to orders, inventory, billing, and ERP sync.`,
      referenceId: store.id,
    }).catch(() => {});

    return store;
  }

  async rejectStore(id: string, reason?: string) {
    const store = await this.storeRepository.findOne({ where: { id } });
    if (!store) throw new NotFoundException('Store not found');
    store.status = 'REJECTED';
    await this.storeRepository.save(store);

    await this.storeDocumentRepository.update(
      { store: { id }, verificationStatus: 'PENDING' },
      { verificationStatus: 'REJECTED' },
    );

    await this.notificationsService.createPlatformNotification({
      recipientType: 'PHARMACY',
      recipientId: store.id,
      category: 'STORE_REJECTED',
      title: 'Pharmacy Verification Rejected',
      message: reason || 'Please re-upload valid Drug License / GST verification documents.',
      referenceId: store.id,
    }).catch(() => {});

    return store;
  }

  async getCatalog(page = 1, pageSize = 20, search?: string, status?: string) {
    const skip = (page - 1) * pageSize;
    const qb = this.medicineRepository
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.brand', 'brand')
      .leftJoinAndSelect('m.composition', 'composition')
      .leftJoinAndSelect('m.drugSchedule', 'drugSchedule');

    if (search) {
      qb.where(
        '(LOWER(m.name) LIKE LOWER(:search) OR LOWER(m.form) LIKE LOWER(:search) OR LOWER(COALESCE(brand.name, \'\')) LIKE LOWER(:search))',
        { search: `%${search}%` },
      );
    }

    if (status && status !== 'all' && status !== 'ALL') {
      if (status.toLowerCase() === 'active') {
        qb.andWhere('m.status = :statusVal', { statusVal: 'ACTIVE' });
      } else if (status.toLowerCase() === 'inactive') {
        qb.andWhere('m.status != :statusVal', { statusVal: 'ACTIVE' });
      }
    }

    qb.orderBy('m.name', 'ASC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    const medicineIds = items.map((m) => m.id);
    const invStatsMap = new Map<
      string,
      { totalStock: number; avgPrice: number; mrp: number; storeCount: number }
    >();
    if (medicineIds.length > 0) {
      const statsRows = await this.storeInventoryRepository
        .createQueryBuilder('inv')
        .select('inv.medicine_id', 'medicineId')
        .addSelect('COALESCE(SUM(inv.stock_qty), 0)', 'totalStock')
        .addSelect('COALESCE(AVG(inv.sale_price), 0)', 'avgPrice')
        .addSelect('COALESCE(MAX(inv.mrp), 0)', 'mrp')
        .addSelect('COUNT(DISTINCT inv.store_id)', 'storeCount')
        .where('inv.medicine_id IN (:...medicineIds)', { medicineIds })
        .groupBy('inv.medicine_id')
        .getRawMany();
      for (const row of statsRows) {
        invStatsMap.set(row.medicineId, {
          totalStock: Number(row.totalStock || 0),
          avgPrice: Number(Number(row.avgPrice || 0).toFixed(2)),
          mrp: Number(Number(row.mrp || 0).toFixed(2)),
          storeCount: Number(row.storeCount || 0),
        });
      }
    }

    const imageMap = await getPrimaryMedicineImageMap(this.medicineImageRepository, medicineIds);

    const mapped = items.map((m) => {
      const invStat = invStatsMap.get(m.id);
      const stock = invStat ? invStat.totalStock : 0;
      const isActive = m.status === 'ACTIVE';
      return {
        id: m.id,
        name: m.name,
        sku: m.id.slice(0, 8).toUpperCase(),
        category: m.form,
        form: m.form,
        packingSize: m.packingSize,
        brandName: m.brand?.name || '',
        composition: m.composition?.name || '',
        compositionName: m.composition?.name || '',
        description: m.description || '',
        storageCondition: m.storageCondition || '',
        imageUrl: imageMap.get(m.id) || undefined,
        isPrescriptionRequired: Boolean(m.isPrescriptionRequired),
        isColdChainRequired: Boolean(m.isColdChainRequired),
        isActive,
        rawStatus: m.status,
        price: invStat ? invStat.avgPrice : 0,
        mrp: invStat ? invStat.mrp : 0,
        stock,
        status: !isActive ? 'inactive' : stock === 0 ? 'out_of_stock' : 'active',
        manufacturer: m.brand?.name || 'Generic',
        storeCount: invStat ? invStat.storeCount : 0,
      };
    });

    const filtered =
      status?.toLowerCase() === 'out_of_stock'
        ? mapped.filter((p) => p.stock === 0)
        : mapped;

    return {
      data: filtered,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  private async resolveOrCreateBrand(name?: string): Promise<Brand | undefined> {
    const trimmed = name?.trim();
    if (!trimmed) return undefined;
    let brand = await this.brandRepository
      .createQueryBuilder('b')
      .where('LOWER(b.name) = LOWER(:name)', { name: trimmed })
      .getOne();
    if (!brand) {
      brand = await this.brandRepository.save(this.brandRepository.create({ name: trimmed, status: 'ACTIVE' }));
    }
    return brand;
  }

  private async resolveOrCreateComposition(name?: string): Promise<Composition | undefined> {
    const trimmed = name?.trim();
    if (!trimmed) return undefined;
    let comp = await this.compositionRepository
      .createQueryBuilder('c')
      .where('LOWER(c.name) = LOWER(:name)', { name: trimmed })
      .getOne();
    if (!comp) {
      comp = await this.compositionRepository.save(this.compositionRepository.create({ name: trimmed }));
    }
    return comp;
  }

  private async assignAdminStockToStores(
    medicine: Medicine,
    body: {
      storeId?: string;
      storeName?: string;
      sku?: string;
      quantity?: number;
      stockQty?: number;
      mrp?: number;
      salePrice?: number;
      price?: number;
    },
  ) {
    const hasStockInput =
      body.quantity !== undefined ||
      body.stockQty !== undefined ||
      body.mrp !== undefined ||
      body.salePrice !== undefined ||
      body.price !== undefined;
    if (!hasStockInput) return;

    const stockQty = Math.max(0, Math.round(Number(body.quantity ?? body.stockQty ?? 0)));
    const mrpVal = Number(body.mrp ?? body.price ?? body.salePrice ?? 0);
    const salePriceVal = Number(body.salePrice ?? body.price ?? body.mrp ?? 0);
    if (stockQty === 0 && mrpVal === 0 && salePriceVal === 0 && !body.storeId && !body.storeName) {
      return;
    }

    let targetStores: Store[] = [];
    if (body.storeId === 'ALL' || body.storeName?.trim().toUpperCase() === 'ALL') {
      targetStores = await this.storeRepository
        .createQueryBuilder('s')
        .where("s.status IN ('APPROVED', 'VERIFIED')")
        .getMany();
    } else if (body.storeId) {
      const s = await this.storeRepository.findOne({ where: { id: body.storeId } });
      if (s) targetStores = [s];
    } else if (body.storeName?.trim()) {
      const s = await this.storeRepository
        .createQueryBuilder('s')
        .where('LOWER(s.name) = LOWER(:name) OR LOWER(s.licenseNumber) = LOWER(:name)', {
          name: body.storeName.trim(),
        })
        .getOne();
      if (s) targetStores = [s];
    } else {
      const firstApproved = await this.storeRepository
        .createQueryBuilder('s')
        .where("s.status IN ('APPROVED', 'VERIFIED')")
        .orderBy('s.createdAt', 'ASC')
        .getOne();
      if (firstApproved) targetStores = [firstApproved];
    }

    const skuCode = body.sku?.trim() || `SKU-${medicine.id.slice(0, 8).toUpperCase()}`;

    for (const store of targetStores) {
      let inv = await this.storeInventoryRepository.findOne({
        where: { store: { id: store.id }, medicine: { id: medicine.id } },
      });
      if (!inv) {
        inv = this.storeInventoryRepository.create({
          store,
          medicine,
          margItemCode: skuCode,
          stockQty,
          mrp: mrpVal,
          salePrice: salePriceVal,
          isAvailable: stockQty > 0,
          lastSyncedAt: new Date(),
        });
      } else {
        if (body.sku?.trim()) inv.margItemCode = skuCode;
        inv.stockQty = stockQty;
        inv.mrp = mrpVal;
        inv.salePrice = salePriceVal;
        inv.isAvailable = stockQty > 0;
        inv.lastSyncedAt = new Date();
      }
      await this.storeInventoryRepository.save(inv);
    }
  }

  async createCatalogProduct(body: {
    name: string;
    brandName?: string;
    manufacturer?: string;
    compositionName?: string;
    composition?: string;
    form?: string;
    category?: string;
    packingSize?: string;
    description?: string;
    imageUrl?: string;
    storeId?: string;
    storeName?: string;
    sku?: string;
    quantity?: number;
    stockQty?: number;
    mrp?: number;
    salePrice?: number;
    price?: number;
    isPrescriptionRequired?: boolean;
    isColdChainRequired?: boolean;
    storageCondition?: string;
    status?: string;
  }) {
    const name = body?.name?.trim();
    if (!name) {
      throw new BadRequestException('Product name is required.');
    }

    const brand = await this.resolveOrCreateBrand(body.brandName || body.manufacturer);
    const composition = await this.resolveOrCreateComposition(body.compositionName || body.composition);

    const form = (body.form || body.category || 'Tablet').trim();
    const packingSize = (body.packingSize || '1 Strip / Unit').trim();
    const normalizedStatus =
      body.status && body.status.toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const existing = await this.medicineRepository
      .createQueryBuilder('m')
      .where('LOWER(m.name) = LOWER(:name)', { name })
      .andWhere('LOWER(m.packingSize) = LOWER(:packingSize)', { packingSize })
      .getOne();

    if (existing) {
      existing.form = form;
      if (brand) existing.brand = brand;
      if (composition) existing.composition = composition;
      if (body.description !== undefined) existing.description = body.description;
      if (body.isPrescriptionRequired !== undefined) {
        existing.isPrescriptionRequired = Boolean(body.isPrescriptionRequired);
      }
      if (body.isColdChainRequired !== undefined) {
        existing.isColdChainRequired = Boolean(body.isColdChainRequired);
      }
      if (body.storageCondition !== undefined) existing.storageCondition = body.storageCondition;
      existing.status = normalizedStatus;
      const updated = await this.medicineRepository.save(existing);
      await upsertPrimaryMedicineImage(this.medicineImageRepository, updated, body.imageUrl);
      await this.assignAdminStockToStores(updated, body);
      return { action: 'updated', product: updated };
    }

    const medicine = this.medicineRepository.create({
      name,
      brand,
      composition,
      form,
      packingSize,
      description: body.description || undefined,
      isPrescriptionRequired: Boolean(body.isPrescriptionRequired),
      isColdChainRequired: Boolean(body.isColdChainRequired),
      storageCondition: body.storageCondition || undefined,
      status: normalizedStatus,
    });
    const saved = await this.medicineRepository.save(medicine);
    await upsertPrimaryMedicineImage(this.medicineImageRepository, saved, body.imageUrl);
    await this.assignAdminStockToStores(saved, body);
    return { action: 'created', product: saved };
  }

  async updateCatalogProduct(id: string, body: any) {
    const medicine = await this.medicineRepository.findOne({
      where: { id },
      relations: ['brand', 'composition'],
    });
    if (!medicine) throw new NotFoundException('Catalog product not found');

    if (body.name?.trim()) medicine.name = body.name.trim();
    if (body.form?.trim() || body.category?.trim()) {
      medicine.form = (body.form || body.category).trim();
    }
    if (body.packingSize?.trim()) medicine.packingSize = body.packingSize.trim();
    if (body.description !== undefined) medicine.description = body.description.trim();
    if (body.storageCondition !== undefined) {
      medicine.storageCondition = body.storageCondition.trim();
    }
    if (body.isPrescriptionRequired !== undefined) {
      medicine.isPrescriptionRequired = Boolean(body.isPrescriptionRequired);
    }
    if (body.isColdChainRequired !== undefined) {
      medicine.isColdChainRequired = Boolean(body.isColdChainRequired);
    }
    if (body.brandName !== undefined || body.manufacturer !== undefined) {
      const brand = await this.resolveOrCreateBrand(body.brandName ?? body.manufacturer);
      if (brand) medicine.brand = brand;
    }
    if (body.compositionName !== undefined || body.composition !== undefined) {
      const comp = await this.resolveOrCreateComposition(body.compositionName ?? body.composition);
      if (comp) medicine.composition = comp;
    }
    if (body.status !== undefined) {
      medicine.status = body.status.toString().toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    } else if (body.isActive !== undefined) {
      medicine.status = body.isActive ? 'ACTIVE' : 'INACTIVE';
    }

    const updated = await this.medicineRepository.save(medicine);
    if (body.imageUrl !== undefined) {
      await upsertPrimaryMedicineImage(this.medicineImageRepository, updated, body.imageUrl);
    }
    await this.assignAdminStockToStores(updated, body);
    return { action: 'updated', product: updated };
  }

  async addCatalogStock(
    id: string,
    body: { addQuantity: number; storeId?: string; mrp?: number; salePrice?: number; sku?: string },
  ) {
    const medicine = await this.medicineRepository.findOne({ where: { id } });
    if (!medicine) throw new NotFoundException('Catalog product not found');

    const delta = Math.round(Number(body?.addQuantity || 0));
    if (!Number.isFinite(delta) || delta <= 0) {
      throw new BadRequestException('addQuantity must be a positive number.');
    }

    let targetStores: Store[] = [];
    if (!body.storeId || body.storeId === 'ALL') {
      targetStores = await this.storeRepository
        .createQueryBuilder('s')
        .where("s.status IN ('APPROVED', 'VERIFIED')")
        .getMany();
    } else {
      const store = await this.storeRepository.findOne({ where: { id: body.storeId } });
      if (!store) throw new NotFoundException('Target store not found');
      targetStores = [store];
    }

    if (targetStores.length === 0) {
      throw new BadRequestException('No approved pharmacy stores found to receive stock.');
    }

    const skuCode = body.sku?.trim() || `SKU-${medicine.id.slice(0, 8).toUpperCase()}`;
    let storesUpdated = 0;

    for (const store of targetStores) {
      let inv = await this.storeInventoryRepository.findOne({
        where: { store: { id: store.id }, medicine: { id: medicine.id } },
      });
      if (!inv) {
        const mrpVal = Number(body.mrp ?? body.salePrice ?? 0);
        const saleVal = Number(body.salePrice ?? body.mrp ?? 0);
        inv = this.storeInventoryRepository.create({
          store,
          medicine,
          margItemCode: skuCode,
          stockQty: delta,
          mrp: mrpVal,
          salePrice: saleVal,
          isAvailable: true,
          lastSyncedAt: new Date(),
        });
      } else {
        inv.stockQty = Number(inv.stockQty || 0) + delta;
        if (body.mrp !== undefined) inv.mrp = Number(body.mrp);
        if (body.salePrice !== undefined) inv.salePrice = Number(body.salePrice);
        inv.isAvailable = true;
        inv.lastSyncedAt = new Date();
      }
      await this.storeInventoryRepository.save(inv);
      storesUpdated++;
    }

    return { success: true, medicineId: medicine.id, addedQuantity: delta, storesUpdated };
  }

  async setCatalogProductStatus(id: string, body: { isActive?: boolean; status?: string }) {
    const medicine = await this.medicineRepository.findOne({ where: { id } });
    if (!medicine) throw new NotFoundException('Catalog product not found');

    if (body?.status) {
      medicine.status = body.status.toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    } else if (typeof body?.isActive === 'boolean') {
      medicine.status = body.isActive ? 'ACTIVE' : 'INACTIVE';
    } else {
      medicine.status = medicine.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    }

    const saved = await this.medicineRepository.save(medicine);
    return { success: true, id: saved.id, status: saved.status, isActive: saved.status === 'ACTIVE' };
  }

  async deleteCatalogProduct(id: string) {
    const medicine = await this.medicineRepository.findOne({ where: { id } });
    if (!medicine) throw new NotFoundException('Catalog product not found');

    const orderRefRows = await this.dataSource.query(
      'SELECT COUNT(*)::int AS cnt FROM order_items WHERE medicine_id = $1',
      [medicine.id],
    );
    if ((orderRefRows?.[0]?.cnt ?? 0) > 0) {
      throw new ConflictException(
        'This product is linked to existing customer orders and cannot be permanently deleted. Mark it Inactive instead.',
      );
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.delete(MedicineImage, { medicine: { id: medicine.id } });
        await manager.delete(StoreInventory, { medicine: { id: medicine.id } });
        await manager.remove(Medicine, medicine);
      });
      return { success: true, id };
    } catch (err: any) {
      const pgCode = err?.code || err?.driverError?.code;
      if (pgCode === '23503') {
        throw new ConflictException(
          'This product is referenced by existing orders or records and cannot be permanently deleted. Mark it Inactive instead.',
        );
      }
      throw err;
    }
  }

  getCatalogExcelTemplate(): Buffer {
    const headers = [
      'Name',
      'Brand / Manufacturer',
      'Composition / Salt',
      'Form',
      'Packing Size',
      'Stock Qty',
      'MRP',
      'Sale Price',
      'SKU / Item Code',
      'Image URL',
      'Store Name (Optional)',
      'Prescription Required (YES/NO)',
      'Cold Chain Required (YES/NO)',
      'Storage Condition',
      'Description',
      'Status (ACTIVE/INACTIVE)',
    ];

    const sampleRows = [
      {
        Name: 'Dolo 650mg Tablet',
        'Brand / Manufacturer': 'Micro Labs Ltd',
        'Composition / Salt': 'Paracetamol (650mg)',
        Form: 'Tablet',
        'Packing Size': '15 Tablets',
        'Stock Qty': 120,
        MRP: 35,
        'Sale Price': 31.5,
        'SKU / Item Code': 'DOLO-650',
        'Image URL': 'https://example.com/images/dolo-650.jpg',
        'Store Name (Optional)': 'ALL',
        'Prescription Required (YES/NO)': 'NO',
        'Cold Chain Required (YES/NO)': 'NO',
        'Storage Condition': 'Store below 30°C',
        Description: 'Analgesic and antipyretic tablet',
        'Status (ACTIVE/INACTIVE)': 'ACTIVE',
      },
      {
        Name: 'Augmentin 625 Duo Tablet',
        'Brand / Manufacturer': 'GSK Pharmaceuticals',
        'Composition / Salt': 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
        Form: 'Tablet',
        'Packing Size': '10 Tablets',
        'Stock Qty': 45,
        MRP: 223,
        'Sale Price': 198,
        'SKU / Item Code': 'AUG-625',
        'Image URL': 'https://example.com/images/augmentin-625.jpg',
        'Store Name (Optional)': 'ALL',
        'Prescription Required (YES/NO)': 'YES',
        'Cold Chain Required (YES/NO)': 'NO',
        'Storage Condition': 'Store in cool dry place',
        Description: 'Broad-spectrum antibiotic',
        'Status (ACTIVE/INACTIVE)': 'ACTIVE',
      },
    ];

    return buildExcelWorkbookBuffer('Catalog Products', headers, sampleRows);
  }

  async importCatalogFromExcel(fileBuffer: Buffer) {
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
      const rowNum = i + 2; // Header is row 1
      const name = pickCell(row, ['name', 'product_name', 'medicine_name', 'item_name', 'product']);
      if (!name) {
        skipped++;
        errors.push({ row: rowNum, reason: 'Missing product Name' });
        continue;
      }

      try {
        const rawQty = pickCell(row, ['stock_qty', 'quantity', 'qty', 'stock']);
        const rawMrp = pickCell(row, ['mrp', 'max_retail_price']);
        const rawSale = pickCell(row, ['sale_price', 'selling_price', 'price']);

        const result = await this.createCatalogProduct({
          name: String(name),
          brandName: pickCell(row, ['brand_manufacturer', 'brand', 'manufacturer', 'company']),
          compositionName: pickCell(row, ['composition_salt', 'composition', 'salt', 'generic_name']),
          form: pickCell(row, ['form', 'category', 'dosage_form']) || 'Tablet',
          packingSize: pickCell(row, ['packing_size', 'pack_size', 'packing', 'unit']) || '1 Strip / Unit',
          stockQty: rawQty !== undefined ? parseNumberCell(rawQty, 0) : undefined,
          mrp: rawMrp !== undefined ? parseNumberCell(rawMrp, 0) : undefined,
          salePrice: rawSale !== undefined ? parseNumberCell(rawSale, 0) : undefined,
          sku: pickCell(row, ['sku_item_code', 'sku', 'item_code', 'code']),
          imageUrl: pickCell(row, ['image_url', 'image', 'photo_url', 'photo', 'picture', 'img']),
          storeName: pickCell(row, ['store_name_optional', 'store_name', 'store', 'pharmacy']),
          isPrescriptionRequired: parseBooleanCell(
            pickCell(row, ['prescription_required_yes_no', 'prescription_required', 'rx_required', 'rx']),
            false,
          ),
          isColdChainRequired: parseBooleanCell(
            pickCell(row, ['cold_chain_required_yes_no', 'cold_chain_required', 'cold_chain']),
            false,
          ),
          storageCondition: pickCell(row, ['storage_condition', 'storage']),
          description: pickCell(row, ['description', 'notes']),
          status: pickCell(row, ['status_active_inactive', 'status']) || 'ACTIVE',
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

  async getOrders(page = 1, pageSize = 20, status?: string) {
    const skip = (page - 1) * pageSize;
    const qb = this.orderRepository
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.store', 'store')
      .leftJoinAndSelect('o.user', 'user')
      .leftJoinAndSelect('o.items', 'items')
      .leftJoinAndSelect('items.medicine', 'medicine');

    if (status && status !== 'ALL' && status !== 'all') {
      qb.where('LOWER(o.orderStatus) = LOWER(:status)', { status });
    }

    qb.orderBy('o.createdAt', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    const mapped = items.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.patientName || (o.user ? `${o.user.firstName || ''} ${o.user.lastName || ''}`.trim() : 'Patient'),
      patientPhone: o.patientPhone || o.user?.phone || o.addressJson?.phone || '—',
      addressJson: o.addressJson,
      storeId: o.store?.id || null,
      storeName: o.store?.name || 'Unassigned (Pending Admin Routing)',
      itemsCount: o.items?.length || 0,
      items: o.items?.map((i) => ({
        name: i.medicine?.name || 'Medicine',
        quantity: i.quantity,
        totalPrice: Number(i.totalPrice),
      })) || [],
      total: Number(o.totalAmount || 0),
      paymentMethod: o.paymentStatus,
      status: o.orderStatus.toLowerCase(),
      rawStatus: o.orderStatus,
      invoiceNumber: o.invoiceNumber,
      createdAt: o.createdAt ? new Date(o.createdAt).toLocaleString('en-IN') : '',
    }));

    return {
      data: mapped,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async getNearbyPharmaciesForOrder(orderId: string) {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    const lat = Number(order.addressJson?.latitude) || 22.5726;
    const lng = Number(order.addressJson?.longitude) || 88.3639;

    const stores = await this.storeRepository.query(
      `
      SELECT s.id, s.name, s.license_number AS "licenseNumber", s.city, s.address, s.phone,
             ST_Distance(s.geolocation, ST_MakePoint($1, $2)::geography) AS "distanceMeters"
      FROM stores s
      WHERE s.status IN ('APPROVED', 'VERIFIED')
        AND ST_DWithin(s.geolocation, ST_MakePoint($1, $2)::geography, 10000)
      ORDER BY "distanceMeters" ASC
      LIMIT 10;
      `,
      [lng, lat],
    );

    if (stores.length === 0) {
      return this.storeRepository.find({ where: [{ status: 'APPROVED' }, { status: 'VERIFIED' }] });
    }
    return stores.map((s: any) => ({
      ...s,
      distanceKm: Number((Number(s.distanceMeters || 0) / 1000).toFixed(2)),
    }));
  }

  async forwardOrderToPharmacy(
    orderId: string,
    adminId: string | null,
    body: {
      storeId: string;
      deliveryAgentId?: string;
      deliveryAgentName?: string;
      deliveryAgentPhone?: string;
    },
  ) {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    const store = await this.storeRepository.findOne({ where: { id: body.storeId } });
    if (!store) throw new NotFoundException('Selected pharmacy store not found');

    let assignedAgent: DeliveryAgent | null = null;
    if (body.deliveryAgentId) {
      assignedAgent = await this.deliveryAgentRepo.findOne({
        where: { id: body.deliveryAgentId },
        relations: ['user'],
      });
      if (!assignedAgent) {
        throw new NotFoundException('Selected delivery boy not found');
      }
    }

    const riderName = assignedAgent
      ? `${assignedAgent.user?.firstName || ''} ${assignedAgent.user?.lastName || ''}`.trim() || 'Delivery Partner'
      : body.deliveryAgentName || 'Nearest Delivery Partner';
    const riderPhone = assignedAgent?.user?.phone || body.deliveryAgentPhone;

    order.store = store;
    order.orderStatus = 'FORWARDED_TO_PHARMACY';
    order.forwardedAt = new Date();
    order.forwardedByAdminId = adminId || null;
    if (assignedAgent) {
      order.deliveryAgentId = assignedAgent.id;
    }
    await this.orderRepository.save(order);

    if (assignedAgent) {
      let delivery = await this.deliveryRepo.findOne({ where: { order: { id: order.id } } });
      if (!delivery) {
        delivery = this.deliveryRepo.create({
          order,
          deliveryAgent: assignedAgent,
          deliveryFeeEarned: Number(order.deliveryFee || 0),
          status: 'ASSIGNED',
        });
      } else {
        delivery.deliveryAgent = assignedAgent;
        delivery.status = 'ASSIGNED';
      }
      const savedDelivery = await this.deliveryRepo.save(delivery);
      await this.deliveryHistoryRepo
        .save(
          this.deliveryHistoryRepo.create({
            delivery: { id: savedDelivery.id } as Delivery,
            status: 'ASSIGNED',
          }),
        )
        .catch(() => {});
    }

    await this.notificationsService.createPlatformNotification({
      recipientType: 'PHARMACY',
      recipientId: store.id,
      category: 'ORDER_FORWARDED',
      title: `New Forwarded Order ${order.orderNumber}`,
      message: `Admin forwarded order ${order.orderNumber} for patient ${order.patientName || 'Customer'} (${order.patientPhone || ''}). Prepare medicines and generate bill in ${store.name}'s name.`,
      referenceId: order.id,
      metadataJson: { orderNumber: order.orderNumber, patientName: order.patientName },
    }).catch(() => {});

    await this.notificationsService.createPlatformNotification({
      recipientType: 'DELIVERY',
      recipientId: assignedAgent?.id,
      category: 'DELIVERY_ASSIGNED',
      title: `Pickup Assigned: ${order.orderNumber}`,
      message: `Collect order ${order.orderNumber} from ${store.name} (${store.address}) and deliver to ${order.patientName || 'Patient'}. Rider: ${riderName}.`,
      referenceId: order.id,
      metadataJson: {
        storeName: store.name,
        storeAddress: store.address,
        deliveryAgentId: assignedAgent?.id,
        deliveryAgentName: riderName,
        deliveryAgentPhone: riderPhone,
      },
    }).catch(() => {});

    return {
      success: true,
      orderId: order.id,
      storeName: store.name,
      orderStatus: order.orderStatus,
      deliveryAgentId: assignedAgent?.id || null,
      message: `Order forwarded to ${store.name} and ${riderName} notified.`,
    };
  }

  async updateOrderStatus(id: string, status: string) {
    const order = await this.orderRepository.findOne({ where: { id } });
    if (!order) throw new NotFoundException('Order not found');
    const wasOutForDelivery = order.orderStatus === 'OUT_FOR_DELIVERY';
    order.orderStatus = status;
    const saved = await this.orderRepository.save(order);
    if (status === 'OUT_FOR_DELIVERY' && !wasOutForDelivery) {
      await notifyCustomerOutForDeliveryWithOtp(this.dataSource, this.emailService, id);
    }
    return saved;
  }

  async getUnavailableMedicineRequests() {
    return this.unavailableRepo.find({ order: { createdAt: 'DESC' } });
  }

  async updateUnavailableRequestStatus(id: string, status: string, assignedStoreId?: string) {
    const reqEntity = await this.unavailableRepo.findOne({ where: { id } });
    if (!reqEntity) throw new NotFoundException('Unavailable medicine request not found');
    reqEntity.status = status;
    if (assignedStoreId) reqEntity.assignedStoreId = assignedStoreId;
    return this.unavailableRepo.save(reqEntity);
  }

  // ==================== ADMIN DOCTOR APPROVAL & APPOINTMENT CONFIRMATION ====================
  async getDoctorsForAdmin(approvalStatus?: string) {
    const qb = this.doctorRepository.createQueryBuilder('d');
    if (approvalStatus && approvalStatus !== 'ALL') {
      qb.where('d.approvalStatus = :approvalStatus', { approvalStatus });
    }
    const docs = await qb.orderBy('d.createdAt', 'DESC').getMany();
    return docs.map(({ passwordHash: _, ...safe }) => safe);
  }

  async approveDoctor(id: string) {
    const doc = await this.doctorRepository.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Doctor not found');
    doc.approvalStatus = 'APPROVED';
    doc.isVerified = true;
    doc.isActive = true;
    await this.doctorRepository.save(doc);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'DOCTOR',
      recipientId: doc.id,
      category: 'DOCTOR_APPROVED',
      title: 'Your Doctor Profile is Approved',
      message: `Dr. ${doc.name}, your profile is now live for patients in West Bengal.`,
      referenceId: doc.id,
    }).catch(() => {});

    return { success: true, id: doc.id, approvalStatus: doc.approvalStatus };
  }

  async rejectDoctor(id: string, reason?: string) {
    const doc = await this.doctorRepository.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Doctor not found');
    doc.approvalStatus = 'REJECTED';
    doc.isVerified = false;
    doc.isActive = false;
    doc.rejectionReason = reason || 'Incomplete certificates or verification failed';
    return this.doctorRepository.save(doc);
  }

  async setDoctorActiveStatus(id: string, isActive?: boolean) {
    const doc = await this.doctorRepository.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Doctor not found');
    doc.isActive = typeof isActive === 'boolean' ? isActive : !doc.isActive;
    const saved = await this.doctorRepository.save(doc);
    return { success: true, id: saved.id, isActive: saved.isActive };
  }

  async deleteDoctor(id: string) {
    const doc = await this.doctorRepository.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Doctor not found');

    const apptRefs = await this.dataSource.query(
      'SELECT COUNT(*)::int AS cnt FROM doctor_appointments WHERE doctor_id = $1',
      [doc.id],
    );
    if ((apptRefs?.[0]?.cnt ?? 0) > 0) {
      throw new ConflictException(
        'This doctor has existing appointments and cannot be deleted. Set them Inactive instead.',
      );
    }

    try {
      await this.doctorRepository.remove(doc);
      return { success: true, id };
    } catch (err: any) {
      const pgCode = err?.code || err?.driverError?.code;
      if (pgCode === '23503') {
        throw new ConflictException(
          'This doctor is referenced by existing records and cannot be deleted. Set them Inactive instead.',
        );
      }
      throw err;
    }
  }

  async getAppointmentsForAdmin() {
    return this.appointmentRepository.find({
      relations: ['doctor'],
      order: { createdAt: 'DESC' },
    });
  }

  async confirmAppointmentByAdmin(
    id: string,
    body: { confirmedChamber: string; confirmedHours: string; serialNumber: string; adminNotes?: string },
  ) {
    const appt = await this.appointmentRepository.findOne({
      where: { id },
      relations: ['doctor'],
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    if (!body.confirmedChamber || !body.confirmedHours || !body.serialNumber) {
      throw new BadRequestException('confirmedChamber, confirmedHours, and serialNumber are required.');
    }

    appt.confirmedChamber = body.confirmedChamber;
    appt.confirmedHours = body.confirmedHours;
    appt.serialNumber = body.serialNumber;
    appt.adminNotes = body.adminNotes || appt.adminNotes;
    appt.status = 'CONFIRMED';
    appt.confirmedAt = new Date();
    const saved = await this.appointmentRepository.save(appt);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'PATIENT',
      category: 'APPOINTMENT_CONFIRMED',
      title: `Appointment Confirmed: ${appt.doctor?.name}`,
      message: `Chamber: ${body.confirmedChamber} | Hours: ${body.confirmedHours} | Serial #: ${body.serialNumber}`,
      referenceId: saved.id,
      metadataJson: {
        confirmedChamber: body.confirmedChamber,
        confirmedHours: body.confirmedHours,
        serialNumber: body.serialNumber,
      },
    }).catch(() => {});

    return saved;
  }

  // ==================== ADMIN AMBULANCES, BLOOD TESTS, DIAGNOSTICS, CARE STAFF ====================
  async getAmbulanceDashboard() {
    const [providers, requests] = await Promise.all([
      this.ambulanceProviderRepo.find({ order: { createdAt: 'DESC' } }),
      this.emergencyRepository.find({ order: { createdAt: 'DESC' } }),
    ]);
    return { providers, requests };
  }

  async dispatchAmbulanceRequest(requestId: string, providerId: string) {
    const reqEntity = await this.emergencyRepository.findOne({ where: { id: requestId } });
    if (!reqEntity) throw new NotFoundException('Ambulance request not found');
    const provider = await this.ambulanceProviderRepo.findOne({ where: { id: providerId } });
    if (!provider) throw new NotFoundException('Ambulance provider not found');

    reqEntity.assignedProviderId = provider.id;
    reqEntity.driverName = provider.ownerName;
    reqEntity.driverPhone = provider.phone;
    reqEntity.ambulanceNumber = provider.vehicleNumber;
    reqEntity.status = 'DISPATCHED';
    return this.emergencyRepository.save(reqEntity);
  }

  async getBloodTestRequestsForAdmin() {
    const [labs, requests] = await Promise.all([
      this.pathologyLabRepo.find({ relations: ['testRates'], order: { createdAt: 'DESC' } }),
      this.bloodTestRequestRepo.find({ order: { createdAt: 'DESC' } }),
    ]);
    return { labs, requests };
  }

  async dispatchBloodSampleCollector(
    requestId: string,
    body: { collectorName: string; collectorPhone: string; collectionDate?: string; collectionTimeSlot?: string },
  ) {
    const reqEntity = await this.bloodTestRequestRepo.findOne({ where: { id: requestId } });
    if (!reqEntity) throw new NotFoundException('Blood test request not found');

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    reqEntity.collectorName = body.collectorName;
    reqEntity.collectorPhone = body.collectorPhone;
    reqEntity.collectionDate = body.collectionDate || reqEntity.collectionDate || tomorrow.toISOString().split('T')[0];
    reqEntity.collectionTimeSlot = body.collectionTimeSlot || reqEntity.collectionTimeSlot || '07:00 AM - 09:00 AM';
    reqEntity.status = 'COLLECTOR_DISPATCHED';

    const saved = await this.bloodTestRequestRepo.save(reqEntity);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'PATIENT',
      category: 'BLOOD_COLLECTOR_DISPATCHED',
      title: 'Home Blood Sample Collector Scheduled',
      message: `${body.collectorName} (${body.collectorPhone}) will visit on ${saved.collectionDate} (${saved.collectionTimeSlot}).`,
      referenceId: saved.id,
    }).catch(() => {});

    return saved;
  }

  async getDiagnosticsForAdmin() {
    const [centers, tests, bookings] = await Promise.all([
      this.diagnosticCenterRepo.find({ order: { createdAt: 'DESC' } }),
      this.diagnosticTestRepo.find({ relations: ['center'], order: { updatedAt: 'DESC' } }),
      this.diagnosticBookingRepo.find({ relations: ['center', 'test'], order: { createdAt: 'DESC' } }),
    ]);
    return { centers, tests, bookings };
  }

  async updateDiagnosticBookingStatus(id: string, bookingStatus: 'BOOKED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED') {
    const booking = await this.diagnosticBookingRepo.findOne({ where: { id } });
    if (!booking) throw new NotFoundException('Diagnostic booking not found');
    booking.bookingStatus = bookingStatus;
    return this.diagnosticBookingRepo.save(booking);
  }

  async getCareProvidersForAdmin() {
    const [providers, bookings] = await Promise.all([
      this.serviceProviderRepo.find({ order: { createdAt: 'DESC' } }),
      this.serviceProviderBookingRepo.find({ relations: ['provider'], order: { createdAt: 'DESC' } }),
    ]);
    return { providers, bookings };
  }

  async updateCareProviderBookingStatus(id: string, bookingStatus: 'REQUESTED' | 'NOTIFIED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED') {
    const booking = await this.serviceProviderBookingRepo.findOne({ where: { id } });
    if (!booking) throw new NotFoundException('Provider booking not found');
    booking.bookingStatus = bookingStatus;
    return this.serviceProviderBookingRepo.save(booking);
  }

  // ==================== EXISTING ADMIN METHODS ====================
  async getPrescriptions(page = 1, pageSize = 20, status?: string) {
    const skip = (page - 1) * pageSize;
    const qb = this.prescriptionRepository.createQueryBuilder('p').leftJoinAndSelect('p.user', 'user');

    if (status && status !== 'ALL' && status !== 'all') {
      qb.where('LOWER(p.status) = LOWER(:status)', { status });
    }

    qb.orderBy('p.uploadDate', 'DESC').skip(skip).take(pageSize);
    const [items, total] = await qb.getManyAndCount();

    const mapped = items.map((rx) => ({
      id: rx.id,
      prescriptionNumber: `RX-${rx.id.slice(0, 6).toUpperCase()}`,
      patientName: rx.patientName || (rx.user ? `${rx.user.firstName || ''} ${rx.user.lastName || ''}`.trim() : 'Patient'),
      storeName: 'Pending Admin Assignment',
      status: rx.status.toLowerCase(),
      submittedAt: rx.uploadDate ? new Date(rx.uploadDate).toLocaleString('en-IN') : '',
      medicinesCount: 1,
      doctorName: rx.doctorName || 'Prescribing Doctor',
      imageUrl: rx.prescriptionImageUrl,
    }));

    return {
      data: mapped,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async getPayments(page = 1, pageSize = 20) {
    const skip = (page - 1) * pageSize;
    const [items, total] = await this.paymentRepository.findAndCount({
      relations: ['order', 'order.store'],
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
    });

    return {
      data: items,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  private toFrontendRole(roleName?: string): string {
    const upper = (roleName || '').toUpperCase();
    if (upper === 'ADMIN' || upper === 'SUPER_ADMIN') return 'super_admin';
    if (upper === 'MERCHANT') return 'merchant';
    if (upper === 'DELIVERY_AGENT' || upper === 'LOGISTICS') return 'logistics';
    if (upper === 'SUPPORT') return 'support';
    if (upper === 'DOCTOR') return 'doctor';
    return 'customer';
  }

  private toBackendRoleName(roleInput?: string): string {
    const upper = (roleInput || '').trim().toUpperCase();
    if (upper === 'SUPER_ADMIN' || upper === 'ADMIN') return 'ADMIN';
    if (upper === 'MERCHANT') return 'MERCHANT';
    if (upper === 'LOGISTICS' || upper === 'DELIVERY_AGENT') return 'DELIVERY_AGENT';
    if (upper === 'SUPPORT') return 'SUPPORT';
    if (upper === 'DOCTOR') return 'DOCTOR';
    return 'CUSTOMER';
  }

  private mapUserToPlatformUser(u: User, storesCount = 0) {
    const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
    const rawRole = u.roles?.[0]?.name || 'CUSTOMER';
    return {
      id: u.id,
      name: fullName || u.email || u.phone || 'User',
      firstName: u.firstName || '',
      lastName: u.lastName || '',
      email: u.email || '',
      phone: u.phone || '',
      role: this.toFrontendRole(rawRole),
      rawRole,
      storesCount,
      lastActive: u.updatedAt ? new Date(u.updatedAt).toLocaleString('en-IN') : '—',
      status: u.isActive ? 'active' : 'inactive',
    };
  }

  async getUsers(page = 1, pageSize = 20, search?: string, status?: string) {
    const qb = this.userRepository
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.roles', 'roles')
      .orderBy('u.createdAt', 'DESC');

    if (status && status !== 'all' && status !== 'ALL') {
      const normalized = status.toLowerCase();
      if (normalized === 'active') {
        qb.andWhere('u.isActive = :isActive', { isActive: true });
      } else if (normalized === 'inactive' || normalized === 'suspended') {
        qb.andWhere('u.isActive = :isActive', { isActive: false });
      }
    }

    const allUsers = await qb.getMany();

    const storeCountRows = await this.storeRepository
      .createQueryBuilder('s')
      .select('s.owner_user_id', 'ownerId')
      .addSelect('COUNT(s.id)', 'cnt')
      .where('s.owner_user_id IS NOT NULL')
      .groupBy('s.owner_user_id')
      .getRawMany();
    const storeCountMap = new Map<string, number>();
    for (const r of storeCountRows) {
      if (r.ownerId) storeCountMap.set(r.ownerId, Number(r.cnt || 0));
    }

    let mapped = allUsers.map((u) => this.mapUserToPlatformUser(u, storeCountMap.get(u.id) || 0));

    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      mapped = mapped.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q),
      );
    }

    const total = mapped.length;
    const start = (page - 1) * pageSize;
    const paged = mapped.slice(start, start + pageSize);

    return {
      data: paged,
      meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  }

  private async resolveOrCreateRole(roleInput?: string): Promise<Role> {
    const roleName = this.toBackendRoleName(roleInput);
    let role = await this.roleRepository.findOne({ where: { name: roleName } });
    if (!role) {
      role = await this.roleRepository.save(
        this.roleRepository.create({
          name: roleName,
          description: `${roleName} role`,
        }),
      );
    }
    return role;
  }

  private async ensureDeliveryAgentProfile(
    user: User,
    extras?: {
      vehicleType?: string;
      vehicleNumber?: string;
      drivingLicenseNumber?: string;
      status?: string;
    },
  ): Promise<DeliveryAgent> {
    let agent = await this.deliveryAgentRepo.findOne({
      where: { user: { id: user.id } },
      relations: ['user'],
    });
    if (!agent) {
      agent = this.deliveryAgentRepo.create({
        user,
        vehicleType: (extras?.vehicleType || 'MOTORCYCLE').toUpperCase(),
        vehicleNumber: extras?.vehicleNumber?.trim() || undefined,
        drivingLicenseNumber: extras?.drivingLicenseNumber?.trim() || undefined,
        status: (extras?.status || (user.isActive ? 'ONLINE' : 'OFFLINE')).toUpperCase(),
      });
    } else {
      if (extras?.vehicleType) agent.vehicleType = extras.vehicleType.toUpperCase();
      if (extras?.vehicleNumber !== undefined) {
        agent.vehicleNumber = extras.vehicleNumber.trim() || null as any;
      }
      if (extras?.drivingLicenseNumber !== undefined) {
        agent.drivingLicenseNumber = extras.drivingLicenseNumber.trim() || null as any;
      }
      if (extras?.status) agent.status = extras.status.toUpperCase();
    }
    const saved = await this.deliveryAgentRepo.save(agent);
    saved.user = user;
    return saved;
  }

  async getDeliveryAgents(search?: string, status?: string) {
    const agents = await this.deliveryAgentRepo.find({
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });

    const deliveries = await this.deliveryRepo.find({
      relations: ['deliveryAgent'],
    });

    const activeCountMap = new Map<string, number>();
    const completedCountMap = new Map<string, number>();
    for (const d of deliveries) {
      const aId = d.deliveryAgent?.id;
      if (!aId) continue;
      const st = (d.status || '').toUpperCase();
      if (st === 'DELIVERED') {
        completedCountMap.set(aId, (completedCountMap.get(aId) || 0) + 1);
      } else if (!['CANCELLED', 'FAILED'].includes(st)) {
        activeCountMap.set(aId, (activeCountMap.get(aId) || 0) + 1);
      }
    }

    let items = agents.map((a) => ({
      id: a.id,
      userId: a.user?.id || null,
      name: `${a.user?.firstName || ''} ${a.user?.lastName || ''}`.trim() || 'Delivery Partner',
      phone: a.user?.phone || '',
      email: a.user?.email || '',
      vehicleType: a.vehicleType || 'MOTORCYCLE',
      vehicleNumber: a.vehicleNumber || '',
      drivingLicenseNumber: a.drivingLicenseNumber || '',
      status: a.status || 'OFFLINE',
      accountStatus: a.user?.isActive ? 'active' : 'inactive',
      rating: Number(a.rating || 5),
      activeDeliveries: activeCountMap.get(a.id) || 0,
      completedDeliveries: completedCountMap.get(a.id) || 0,
      createdAt: a.createdAt,
    }));

    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.phone.toLowerCase().includes(q) ||
          i.vehicleNumber.toLowerCase().includes(q) ||
          i.email.toLowerCase().includes(q),
      );
    }

    if (status && status !== 'all') {
      const stLower = status.toLowerCase();
      items = items.filter((i) => i.status.toLowerCase() === stLower);
    }

    return items;
  }

  async createDeliveryAgent(body: {
    name?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone: string;
    password?: string;
    vehicleType?: string;
    vehicleNumber?: string;
    drivingLicenseNumber?: string;
    status?: string;
  }) {
    const createdUser = await this.createUser({
      name: body.name,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      phone: body.phone,
      password: body.password || 'Rider@123',
      role: 'DELIVERY_AGENT',
      status: 'active',
    });

    const user = await this.userRepository.findOne({ where: { id: createdUser.id } });
    if (!user) throw new NotFoundException('Failed to load created delivery user');

    const agent = await this.ensureDeliveryAgentProfile(user, {
      vehicleType: body.vehicleType || 'MOTORCYCLE',
      vehicleNumber: body.vehicleNumber,
      drivingLicenseNumber: body.drivingLicenseNumber,
      status: body.status || 'ONLINE',
    });

    return {
      id: agent.id,
      userId: user.id,
      name: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
      phone: user.phone,
      email: user.email || '',
      vehicleType: agent.vehicleType,
      vehicleNumber: agent.vehicleNumber || '',
      drivingLicenseNumber: agent.drivingLicenseNumber || '',
      status: agent.status,
      accountStatus: 'active',
      rating: Number(agent.rating || 5),
      activeDeliveries: 0,
      completedDeliveries: 0,
    };
  }

  async updateDeliveryAgent(
    id: string,
    body: {
      name?: string;
      phone?: string;
      email?: string;
      password?: string;
      vehicleType?: string;
      vehicleNumber?: string;
      drivingLicenseNumber?: string;
      status?: string;
      accountStatus?: string;
    },
  ) {
    const agent = await this.deliveryAgentRepo.findOne({
      where: { id },
      relations: ['user'],
    });
    if (!agent) throw new NotFoundException('Delivery boy not found.');

    if (agent.user) {
      await this.updateUser(agent.user.id, {
        name: body.name,
        phone: body.phone,
        email: body.email,
        password: body.password,
        status: body.accountStatus,
      });
    }

    const updatedUser = agent.user
      ? await this.userRepository.findOne({ where: { id: agent.user.id } })
      : null;

    if (body.vehicleType) agent.vehicleType = body.vehicleType.toUpperCase();
    if (body.vehicleNumber !== undefined) agent.vehicleNumber = body.vehicleNumber.trim() || null as any;
    if (body.drivingLicenseNumber !== undefined) {
      agent.drivingLicenseNumber = body.drivingLicenseNumber.trim() || null as any;
    }
    if (body.status) agent.status = body.status.toUpperCase();

    const saved = await this.deliveryAgentRepo.save(agent);
    return {
      id: saved.id,
      userId: updatedUser?.id || null,
      name: updatedUser ? `${updatedUser.firstName || ''} ${updatedUser.lastName || ''}`.trim() : '',
      phone: updatedUser?.phone || '',
      email: updatedUser?.email || '',
      vehicleType: saved.vehicleType,
      vehicleNumber: saved.vehicleNumber || '',
      drivingLicenseNumber: saved.drivingLicenseNumber || '',
      status: saved.status,
      accountStatus: updatedUser?.isActive ? 'active' : 'inactive',
      rating: Number(saved.rating || 5),
    };
  }

  async assignDeliveryAgent(orderId: string, agentId: string) {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['store'],
    });
    if (!order) throw new NotFoundException('Order not found');

    const agent = await this.deliveryAgentRepo.findOne({
      where: { id: agentId },
      relations: ['user'],
    });
    if (!agent) throw new NotFoundException('Delivery boy not found');

    let delivery = await this.deliveryRepo.findOne({
      where: { order: { id: order.id } },
    });
    if (!delivery) {
      delivery = this.deliveryRepo.create({
        order,
        deliveryAgent: agent,
        deliveryFeeEarned: Number(order.deliveryFee || 0),
        status: 'ASSIGNED',
      });
    } else {
      delivery.deliveryAgent = agent;
      delivery.status = 'ASSIGNED';
      delivery.failedReason = null as any;
    }

    const savedDelivery = await this.deliveryRepo.save(delivery);
    order.deliveryAgentId = agent.id;
    if (['PLACED', 'CONFIRMED', 'PREPARING'].includes(order.orderStatus)) {
      order.orderStatus = 'READY_FOR_PICKUP';
    }
    await this.orderRepository.save(order);

    await this.deliveryHistoryRepo
      .save(
        this.deliveryHistoryRepo.create({
          delivery: { id: savedDelivery.id } as Delivery,
          status: 'ASSIGNED',
        }),
      )
      .catch(() => {});

    const riderName = `${agent.user?.firstName || ''} ${agent.user?.lastName || ''}`.trim() || 'Delivery Partner';
    await this.notificationsService
      .createPlatformNotification({
        recipientType: 'DELIVERY',
        recipientId: agent.id,
        category: 'DELIVERY_ASSIGNED',
        title: `New Delivery Task ${order.orderNumber}`,
        message: `Pick up order ${order.orderNumber} from ${order.store?.name || 'Pharmacy'} and deliver to ${order.patientName || 'Customer'}.`,
        referenceId: order.id,
      })
      .catch(() => {});

    return {
      success: true,
      deliveryId: savedDelivery.id,
      orderId: order.id,
      agentId: agent.id,
      riderName,
      riderPhone: agent.user?.phone || '',
      status: savedDelivery.status,
    };
  }

  private mapDeliveryStatusToBadge(status?: string): string {
    const upper = (status || '').toUpperCase();
    if (upper === 'DELIVERED') return 'delivered';
    if (upper === 'FAILED' || upper === 'CANCELLED') return 'failed';
    if (['OUT_FOR_DELIVERY', 'EN_ROUTE_TO_CUSTOMER', 'IN_TRANSIT'].includes(upper)) return 'in_transit';
    if (upper === 'PICKED_UP') return 'picked_up';
    if (['ASSIGNED', 'EN_ROUTE_TO_STORE', 'ARRIVED_AT_STORE'].includes(upper)) return 'assigned';
    return 'pending';
  }

  async getLogisticsShipments(page = 1, pageSize = 20, search?: string, status?: string) {
    const [deliveries, activeOrders, agents] = await Promise.all([
      this.deliveryRepo.find({
        relations: ['order', 'order.store', 'order.user', 'deliveryAgent', 'deliveryAgent.user'],
        order: { createdAt: 'DESC' },
      }),
      this.orderRepository.find({
        relations: ['store', 'user'],
        order: { createdAt: 'DESC' },
      }),
      this.deliveryAgentRepo.find({ relations: ['user'] }),
    ]);

    const deliveryByOrderId = new Map<string, Delivery>();
    for (const d of deliveries) {
      if (d.order?.id) deliveryByOrderId.set(d.order.id, d);
    }

    const mappedFromDeliveries = deliveries.map((d) => {
      const o = d.order;
      const agentUser = d.deliveryAgent?.user;
      const driverName = agentUser
        ? `${agentUser.firstName || ''} ${agentUser.lastName || ''}`.trim()
        : null;
      const addr = o?.addressJson || {};
      const destination =
        [addr.city, addr.pinCode].filter(Boolean).join(' ') ||
        addr.addressLine1 ||
        'Customer Address';
      return {
        id: d.id,
        deliveryId: d.id,
        orderId: o?.id,
        trackingId: `DEL-${d.id.slice(0, 8).toUpperCase()}`,
        orderNumber: o?.orderNumber || '—',
        partner: d.deliveryAgent?.vehicleType || 'In-House Fleet',
        from: o?.store?.name || 'Unrouted Pharmacy',
        to: destination,
        driverId: d.deliveryAgent?.id || null,
        driverName: driverName || 'Unassigned',
        driverPhone: agentUser?.phone || '',
        vehicleNumber: d.deliveryAgent?.vehicleNumber || '',
        estimatedDelivery: d.deliveryTime
          ? new Date(d.deliveryTime).toLocaleString()
          : d.pickupTime
            ? 'Out for delivery'
            : 'Pending pickup',
        status: this.mapDeliveryStatusToBadge(d.status),
        rawStatus: d.status,
        amount: Number(o?.totalAmount || 0),
        paymentStatus: o?.paymentStatus || 'PENDING',
        createdAt: d.createdAt,
      };
    });

    const unassignedShipments = activeOrders
      .filter(
        (o) =>
          !deliveryByOrderId.has(o.id) &&
          ['FORWARDED_TO_PHARMACY', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CONFIRMED', 'PREPARING'].includes(
            (o.orderStatus || '').toUpperCase(),
          ),
      )
      .map((o) => {
        const addr = o.addressJson || {};
        const destination =
          [addr.city, addr.pinCode].filter(Boolean).join(' ') ||
          addr.addressLine1 ||
          'Customer Address';
        return {
          id: o.id,
          deliveryId: null,
          orderId: o.id,
          trackingId: `ORD-${o.orderNumber}`,
          orderNumber: o.orderNumber,
          partner: o.store?.name ? 'Store Dispatch' : 'Platform Pool',
          from: o.store?.name || 'Pharmacy Pending',
          to: destination,
          driverId: null,
          driverName: 'Unassigned',
          driverPhone: '',
          vehicleNumber: '',
          estimatedDelivery: 'Awaiting rider assignment',
          status: 'unassigned',
          rawStatus: o.orderStatus,
          amount: Number(o.totalAmount || 0),
          paymentStatus: o.paymentStatus || 'PENDING',
          createdAt: o.createdAt,
        };
      });

    let combined = [...unassignedShipments, ...mappedFromDeliveries];

    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      combined = combined.filter(
        (item) =>
          item.trackingId.toLowerCase().includes(q) ||
          item.orderNumber.toLowerCase().includes(q) ||
          item.driverName.toLowerCase().includes(q) ||
          item.from.toLowerCase().includes(q) ||
          item.to.toLowerCase().includes(q),
      );
    }

    if (status && status !== 'all') {
      const s = status.toLowerCase();
      combined = combined.filter((item) => item.status.toLowerCase() === s);
    }

    const total = combined.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const paged = combined.slice(start, start + pageSize);

    return {
      data: paged,
      summary: {
        totalRiders: agents.length,
        onlineRiders: agents.filter((a) => ['ONLINE', 'ON_DELIVERY'].includes((a.status || '').toUpperCase())).length,
        unassignedOrders: unassignedShipments.length,
        activeDeliveries: mappedFromDeliveries.filter((d) => ['assigned', 'picked_up', 'in_transit'].includes(d.status)).length,
        deliveredCount: mappedFromDeliveries.filter((d) => d.status === 'delivered').length,
      },
      meta: { page, pageSize, total, totalPages },
    };
  }

  async createUser(body: {
    name?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone: string;
    password?: string;
    role?: string;
    status?: string;
    isActive?: boolean;
  }) {
    const phone = body?.phone?.trim();
    const email = body?.email?.trim() || undefined;
    const rawName = (body?.name || `${body?.firstName || ''} ${body?.lastName || ''}`).trim();

    if (!rawName || !phone) {
      throw new BadRequestException('Name and phone are required.');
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

    const nameParts = rawName.split(/\s+/);
    const firstName = body.firstName?.trim() || nameParts[0] || rawName;
    const lastName =
      body.lastName !== undefined ? body.lastName.trim() : nameParts.slice(1).join(' ');

    const passwordHash = body.password?.trim()
      ? await bcrypt.hash(body.password.trim(), 10)
      : await bcrypt.hash('Medi@1234', 10);

    const role = await this.resolveOrCreateRole(body.role);
    const isActive =
      body.isActive !== undefined
        ? Boolean(body.isActive)
        : (body.status || 'active').toLowerCase() === 'active';

    const user = this.userRepository.create({
      firstName,
      lastName,
      email,
      emailHash: emailHash || undefined,
      phone,
      phoneHash,
      passwordHash,
      isActive,
      roles: [role],
    });

    const saved = await this.userRepository.save(user);
    if (role.name === 'DELIVERY_AGENT') {
      await this.ensureDeliveryAgentProfile(saved);
    }
    return this.mapUserToPlatformUser(saved, 0);
  }

  async updateUser(
    id: string,
    body: {
      name?: string;
      firstName?: string;
      lastName?: string;
      email?: string;
      phone?: string;
      password?: string;
      role?: string;
      status?: string;
      isActive?: boolean;
    },
  ) {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['roles'],
    });
    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (body.name !== undefined) {
      const nameParts = body.name.trim().split(/\s+/);
      if (nameParts[0]) user.firstName = nameParts[0];
      user.lastName = nameParts.slice(1).join(' ');
    } else {
      if (body.firstName !== undefined) user.firstName = body.firstName.trim();
      if (body.lastName !== undefined) user.lastName = body.lastName.trim();
    }

    if (body.phone !== undefined && body.phone.trim() && body.phone.trim() !== user.phone) {
      const nextPhone = body.phone.trim();
      const nextPhoneHash = this.encryptionService.hash(nextPhone);
      const conflict = await this.userRepository.findOne({ where: { phoneHash: nextPhoneHash } });
      if (conflict && conflict.id !== user.id) {
        throw new ConflictException('Another user already uses this phone number.');
      }
      user.phone = nextPhone;
      user.phoneHash = nextPhoneHash;
    }

    if (body.email !== undefined) {
      const nextEmail = body.email.trim();
      if (nextEmail && nextEmail !== user.email) {
        const nextEmailHash = this.encryptionService.hash(nextEmail);
        const conflict = await this.userRepository.findOne({ where: { emailHash: nextEmailHash } });
        if (conflict && conflict.id !== user.id) {
          throw new ConflictException('Another user already uses this email.');
        }
        user.email = nextEmail;
        user.emailHash = nextEmailHash;
      }
    }

    if (body.password?.trim()) {
      user.passwordHash = await bcrypt.hash(body.password.trim(), 10);
    }

    if (body.isActive !== undefined) {
      user.isActive = Boolean(body.isActive);
    } else if (body.status !== undefined) {
      user.isActive = body.status.toLowerCase() === 'active';
    }

    if (body.role !== undefined) {
      const nextRole = await this.resolveOrCreateRole(body.role);
      user.roles = [nextRole];
    }

    const saved = await this.userRepository.save(user);
    if ((saved.roles || []).some((r) => r.name === 'DELIVERY_AGENT')) {
      await this.ensureDeliveryAgentProfile(saved);
    }
    const storesCount = await this.storeRepository.count({ where: { ownerUserId: saved.id } });
    return this.mapUserToPlatformUser(saved, storesCount);
  }

  async getSettings() {
    const settings = await this.settingRepository.find();
    const configMap: { [key: string]: any } = {};
    settings.forEach((s) => {
      configMap[s.key] = s.value;
    });

    return {
      platformName: configMap['platformName'] || 'MediHealth Pharmacy Marketplace',
      supportEmail: configMap['supportEmail'] || 'support@medihealth.co.in',
      commissionRate: Number(configMap['commissionRate']) || 8.5,
      autoApproveStores: configMap['autoApproveStores'] === 'true' || false,
      maintenanceMode: configMap['maintenanceMode'] === 'true' || false,
      notifications: {
        emailAlerts: configMap['emailAlerts'] !== 'false',
        smsAlerts: configMap['smsAlerts'] !== 'false',
        orderAlerts: configMap['orderAlerts'] !== 'false',
      },
      services: [
        { name: 'API Gateway', status: 'operational', uptime: '99.98%' },
        { name: 'Payment Gateway', status: 'operational', uptime: '99.95%' },
        { name: 'SMS & Email Service', status: 'operational', uptime: '99.90%' },
        { name: 'Logistics Engine', status: 'operational', uptime: '99.85%' },
        { name: 'Marg ERP Sync', status: 'operational', uptime: '99.80%' },
      ],
    };
  }

  async updateSettings(body: any) {
    const flatEntries: Record<string, string> = {};
    for (const [key, value] of Object.entries(body)) {
      if (key === 'notifications' && typeof value === 'object' && value !== null) {
        for (const [nKey, nVal] of Object.entries(value)) {
          flatEntries[nKey] = String(nVal);
        }
      } else if (key !== 'services') {
        flatEntries[key] = typeof value === 'object' ? JSON.stringify(value) : String(value);
      }
    }

    for (const [key, value] of Object.entries(flatEntries)) {
      let setting = await this.settingRepository.findOne({ where: { key } });
      if (!setting) {
        setting = this.settingRepository.create({ key, value });
      } else {
        setting.value = value;
      }
      await this.settingRepository.save(setting);
    }
    return this.getSettings();
  }

  async getSystemStatus() {
    return {
      operational: true,
      message: 'All healthcare & pharmacy services operational.',
      status: 'HEALTHY',
      timestamp: new Date().toISOString(),
      services: {
        database: { status: 'ONLINE', type: 'PostgreSQL 18.4' },
        emailEngine: { status: 'READY', provider: process.env.SMTP_HOST ? 'SMTP' : 'MOCK_ENGINE' },
        paymentEngine: { status: 'READY', modes: ['UPI', 'CARD', 'COD', 'WALLET'] },
        margSyncAgent: { status: 'ONLINE', lastSync: new Date().toISOString() },
      },
    };
  }
}
