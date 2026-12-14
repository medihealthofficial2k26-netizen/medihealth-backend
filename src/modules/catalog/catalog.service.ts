import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Medicine } from './entities/medicine.entity';
import { MedicineImage } from './entities/medicine-image.entity';
import { Store } from './entities/store.entity';
import { getPrimaryMedicineImageMap } from '../../common/utils/medicine-image.util';

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(Medicine)
    private medicineRepository: Repository<Medicine>,
    @InjectRepository(MedicineImage)
    private medicineImageRepository: Repository<MedicineImage>,
    @InjectRepository(Store)
    private storeRepository: Repository<Store>,
  ) {}

  /**
   * Search active medicines within a 10km spatial proximity radius using PostGIS.
   * NOTE: Pharmacy name is intentionally masked from customers per platform policy.
   */
  async searchMedicineByLocation(
    searchQuery: string,
    latitude: number,
    longitude: number,
    radiusKm: number = 10,
  ) {
    const radiusMeters = radiusKm * 1000;

    const rows = await this.medicineRepository.query(
      `
      SELECT 
        m.id AS "medicineId",
        m.name AS "medicineName",
        m.packing_size AS "packingSize",
        m.form AS "form",
        m.is_prescription_required AS "isPrescriptionRequired",
        m.is_cold_chain_required AS "isColdChainRequired",
        b.name AS "brandName",
        c.name AS "compositionName",
        si.stock_qty AS "stockQty",
        si.mrp AS "mrp",
        si.sale_price AS "salePrice",
        s.id AS "storeId",
        s.city AS "storeCity",
        ST_Distance(s.geolocation, ST_MakePoint($1, $2)::geography) AS "distanceMeters"
      FROM medicines m
      INNER JOIN store_inventory si ON si.medicine_id = m.id
      INNER JOIN stores s ON s.id = si.store_id
      LEFT JOIN brands b ON b.id = m.brand_id
      LEFT JOIN compositions c ON c.id = m.composition_id
      WHERE 
        (m.name ILIKE $3 OR c.name ILIKE $3)
        AND s.status IN ('APPROVED', 'VERIFIED')
        AND si.stock_qty > 0
        AND si.is_available = true
        AND ST_DWithin(s.geolocation, ST_MakePoint($1, $2)::geography, $4)
      ORDER BY "distanceMeters" ASC, si.stock_qty DESC
      LIMIT 50;
      `,
      [longitude, latitude, `%${searchQuery}%`, radiusMeters],
    );

    const imageMap = await getPrimaryMedicineImageMap(
      this.medicineImageRepository,
      Array.from(new Set(rows.map((r: any) => r.medicineId).filter(Boolean))),
    );

    return rows.map((row: any, idx: number) => {
      const distanceMeters = Number(row.distanceMeters || 0);
      return {
        medicineId: row.medicineId,
        medicineName: row.medicineName,
        imageUrl: imageMap.get(row.medicineId) || '/assets/images/medicines/default-tablet.png',
        packingSize: row.packingSize,
        form: row.form,
        isPrescriptionRequired: row.isPrescriptionRequired,
        isColdChainRequired: row.isColdChainRequired,
        brandName: row.brandName,
        compositionName: row.compositionName,
        stockQty: Number(row.stockQty || 0),
        availabilityStatus: Number(row.stockQty || 0) > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
        mrp: Number(row.mrp || 0),
        salePrice: Number(row.salePrice || 0),
        storeId: row.storeId,
        // Mask pharmacy identity from customers
        pharmacyLabel: `Verified Partner Pharmacy #${idx + 1}`,
        storeCity: row.storeCity || 'West Bengal',
        distanceMeters,
        distanceKm: Number((distanceMeters / 1000).toFixed(2)),
      };
    });
  }

  /**
   * General medicine list with optional search and limit (without requiring GPS)
   */
  async listMedicines(search?: string, limit: number = 50) {
    const query = this.medicineRepository.createQueryBuilder('m')
      .leftJoinAndSelect('m.brand', 'brand')
      .leftJoinAndSelect('m.composition', 'composition')
      .leftJoinAndSelect('m.drugSchedule', 'drugSchedule')
      .where('m.status = :status', { status: 'ACTIVE' });

    if (search) {
      query.andWhere('(m.name ILIKE :search OR composition.name ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    const items = await query.take(limit).getMany();
    const imageMap = await getPrimaryMedicineImageMap(
      this.medicineImageRepository,
      items.map((m) => m.id),
    );
    return items.map((m) => ({ ...m, imageUrl: imageMap.get(m.id) || '/assets/images/medicines/default-tablet.png' }));
  }

  /**
   * Get featured medicines for home display
   */
  async getFeaturedMedicines(limit: number = 10) {
    const items = await this.medicineRepository.find({
      where: { status: 'ACTIVE' },
      relations: ['brand', 'composition', 'drugSchedule'],
      take: limit,
      order: { name: 'ASC' },
    });
    const ids = items.map((m) => m.id);
    const imageMap = await getPrimaryMedicineImageMap(this.medicineImageRepository, ids);

    const priceMap = new Map<string, { salePrice: number; mrp: number; storeId: string }>();
    if (ids.length > 0) {
      const invRows = await this.medicineRepository.query(
        `
        SELECT DISTINCT ON (si.medicine_id)
          si.medicine_id AS "medicineId",
          si.sale_price AS "salePrice",
          si.mrp AS "mrp",
          si.store_id AS "storeId"
        FROM store_inventory si
        INNER JOIN stores s ON s.id = si.store_id
        WHERE si.medicine_id = ANY($1::uuid[])
          AND si.is_available = true
          AND si.stock_qty > 0
          AND s.status IN ('APPROVED', 'VERIFIED')
        ORDER BY si.medicine_id, si.sale_price ASC
        `,
        [ids],
      );
      for (const r of invRows) {
        priceMap.set(r.medicineId, {
          salePrice: Number(r.salePrice || 30),
          mrp: Number(r.mrp || 35),
          storeId: r.storeId || '',
        });
      }
    }

    return items.map((m) => {
      const pricing = priceMap.get(m.id);
      return {
        ...m,
        imageUrl: imageMap.get(m.id) || '/assets/images/medicines/default-tablet.png',
        salePrice: pricing?.salePrice ?? 30,
        mrp: pricing?.mrp ?? 35,
        storeId: pricing?.storeId ?? '',
      };
    });
  }

  /**
   * Get medicine detail by ID with composition substitutes
   */
  async getMedicineById(id: string) {
    const medicine = await this.medicineRepository.findOne({
      where: { id },
      relations: ['brand', 'composition', 'drugSchedule'],
    });

    if (!medicine) return null;

    const imageMap = await getPrimaryMedicineImageMap(this.medicineImageRepository, [medicine.id]);

    // Find substitutes with matching composition
    let substitutes: Medicine[] = [];
    if (medicine.composition?.id) {
      substitutes = await this.medicineRepository.find({
        where: {
          composition: { id: medicine.composition.id },
          status: 'ACTIVE',
        },
        relations: ['brand'],
        take: 5,
      });
      // Filter out self
      substitutes = substitutes.filter((s) => s.id !== id);
    }

    return {
      ...medicine,
      imageUrl: imageMap.get(medicine.id) || '/assets/images/medicines/default-tablet.png',
      substitutes,
    };
  }
}
