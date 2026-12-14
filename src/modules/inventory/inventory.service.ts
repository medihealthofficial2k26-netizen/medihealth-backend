import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { StoreInventory } from './entities/store-inventory.entity';
import { InventoryBatch } from './entities/inventory-batch.entity';
import { StockLedger } from './entities/stock-ledger.entity';
import { MargItemMapping } from './entities/marg-item-mapping.entity';
import { Store } from '../catalog/entities/store.entity';
import { Medicine } from '../catalog/entities/medicine.entity';

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(StoreInventory)
    private storeInventoryRepository: Repository<StoreInventory>,
    @InjectRepository(InventoryBatch)
    private batchRepository: Repository<InventoryBatch>,
    @InjectRepository(StockLedger)
    private ledgerRepository: Repository<StockLedger>,
    @InjectRepository(MargItemMapping)
    private mappingRepository: Repository<MargItemMapping>,
    @InjectRepository(Store)
    private storeRepository: Repository<Store>,
    @InjectRepository(Medicine)
    private medicineRepository: Repository<Medicine>,
    private dataSource: DataSource,
  ) {}

  /**
   * Process raw items payload pushed from the on-premise Marg ERP Sync Agent.
   * Runs inside a SQL Transaction to ensure database-level consistency.
   */
  async syncInventoryFromMarg(storeId: string, syncItems: any[]) {
    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) {
      throw new NotFoundException(`Store with ID ${storeId} not found`);
    }

    let recordsSynced = 0;

    // Use connection query runner to implement database transactions
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (const item of syncItems) {
        const { marg_item_code, marg_item_name, mrp, sale_price, stock_qty, batches } = item;

        // 1. Resolve or Create Marg ERP Mapping record
        let mapping = await queryRunner.manager.findOne(MargItemMapping, {
          where: { store: { id: storeId }, margItemCode: marg_item_code },
        });

        if (!mapping) {
          mapping = queryRunner.manager.create(MargItemMapping, {
            store,
            margItemCode: marg_item_code,
            margItemName: marg_item_name,
            mappingStatus: 'UNMAPPED',
          });
          await queryRunner.manager.save(MargItemMapping, mapping);
        }

        // 2. If mapped, proceed to update active inventory
        if (mapping.mappedMedicine) {
          let inventory = await queryRunner.manager.findOne(StoreInventory, {
            where: { store: { id: storeId }, medicine: { id: mapping.mappedMedicine.id } },
          });

          const oldQty = inventory ? inventory.stockQty : 0;
          const qtyChange = stock_qty - oldQty;

          if (!inventory) {
            inventory = queryRunner.manager.create(StoreInventory, {
              store,
              medicine: mapping.mappedMedicine,
              margItemCode: marg_item_code,
              stockQty: stock_qty,
              mrp,
              salePrice: sale_price,
              isAvailable: stock_qty > 0,
              lastSyncedAt: new Date(),
            });
          } else {
            inventory.stockQty = stock_qty;
            inventory.mrp = mrp;
            inventory.salePrice = sale_price;
            inventory.isAvailable = stock_qty > 0;
            inventory.lastSyncedAt = new Date();
          }

          const savedInventory = await queryRunner.manager.save(StoreInventory, inventory);

          // 3. Update Batch structures if detailed batches are provided
          if (batches && Array.isArray(batches)) {
            for (const b of batches) {
              let batchEntity = await queryRunner.manager.findOne(InventoryBatch, {
                where: { storeInventory: { id: savedInventory.id }, batchNumber: b.batch_number },
              });

              if (!batchEntity) {
                batchEntity = queryRunner.manager.create(InventoryBatch, {
                  storeInventory: savedInventory,
                  batchNumber: b.batch_number,
                  expiryDate: new Date(b.expiry_date),
                  stockQty: b.stock_qty,
                  status: 'AVAILABLE',
                });
              } else {
                batchEntity.stockQty = b.stock_qty;
              }

              const savedBatch = await queryRunner.manager.save(InventoryBatch, batchEntity);

              // Log batch level stock adjustment inside double entry ledger
              const ledgerEntry = queryRunner.manager.create(StockLedger, {
                storeInventory: savedInventory,
                batch: savedBatch,
                qtyChange: b.stock_qty,
                movementType: 'MARG_SYNC',
                notes: `Synced batch ${b.batch_number} from Marg ERP`,
              });
              await queryRunner.manager.save(StockLedger, ledgerEntry);
            }
          } else {
            // Log base inventory level stock adjustments if batch breakdown is absent
            if (qtyChange !== 0) {
              const ledgerEntry = queryRunner.manager.create(StockLedger, {
                storeInventory: savedInventory,
                qtyChange,
                movementType: 'MARG_SYNC',
                notes: `Base quantity synced from Marg ERP. Delta: ${qtyChange}`,
              });
              await queryRunner.manager.save(StockLedger, ledgerEntry);
            }
          }

          recordsSynced++;
        }
      }

      await queryRunner.commitTransaction();
      return { status: 'SUCCESS', recordsSynced };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Manual Web Dashboard inventory updater. Permits standalone changes on "our side".
   */
  async updateInventoryManually(
    storeId: string,
    medicineId: string,
    updateDto: { stockQty: number; mrp: number; salePrice: number; rackLocation?: string },
  ) {
    let inventory = await this.storeInventoryRepository.findOne({
      where: { store: { id: storeId }, medicine: { id: medicineId } },
    });

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const oldQty = inventory ? inventory.stockQty : 0;
      const qtyChange = updateDto.stockQty - oldQty;

      if (!inventory) {
        const store = await this.storeRepository.findOne({ where: { id: storeId } });
        if (!store) throw new NotFoundException('Store not found');

        inventory = queryRunner.manager.create(StoreInventory, {
          store,
          medicine: { id: medicineId } as any,
          margItemCode: 'MANUAL_ENTRY', // No ERP link
          stockQty: updateDto.stockQty,
          mrp: updateDto.mrp,
          salePrice: updateDto.salePrice,
          rackLocation: updateDto.rackLocation,
          isAvailable: updateDto.stockQty > 0,
        });
      } else {
        inventory.stockQty = updateDto.stockQty;
        inventory.mrp = updateDto.mrp;
        inventory.salePrice = updateDto.salePrice;
        if (updateDto.rackLocation !== undefined) {
          inventory.rackLocation = updateDto.rackLocation;
        }
        inventory.isAvailable = updateDto.stockQty > 0;
      }

      const savedInventory = await queryRunner.manager.save(StoreInventory, inventory);

      if (qtyChange !== 0) {
        const ledgerEntry = queryRunner.manager.create(StockLedger, {
          storeInventory: savedInventory,
          qtyChange,
          movementType: 'MANUAL_ADJUSTMENT',
          notes: 'Manual inventory change applied from Merchant Web Dashboard',
        });
        await queryRunner.manager.save(StockLedger, ledgerEntry);
      }

      await queryRunner.commitTransaction();
      return savedInventory;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Universal ERP / Pharmacy Software Stock Sync (Marg or any billing software API).
   * Automatically matches or creates catalog medicines and marks stock as available.
   */
  async syncGenericPharmacySoftware(
    storeId: string,
    items: {
      itemCode?: string;
      marg_item_code?: string;
      itemName?: string;
      marg_item_name?: string;
      mrp: number;
      salePrice?: number;
      sale_price?: number;
      stockQty?: number;
      stock_qty?: number;
      form?: string;
      packingSize?: string;
    }[],
    apiKey?: string,
    softwareType?: string,
  ) {
    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) throw new NotFoundException(`Store with ID ${storeId} not found`);

    if (apiKey && store.apiKey && apiKey !== store.apiKey) {
      throw new NotFoundException('Invalid store API key');
    }

    if (softwareType && store.softwareType !== softwareType) {
      store.softwareType = softwareType;
      await this.storeRepository.save(store);
    }

    let syncedCount = 0;
    for (const raw of items) {
      const code = raw.itemCode || raw.marg_item_code || `SKU-${Date.now()}-${syncedCount}`;
      const name = raw.itemName || raw.marg_item_name;
      if (!name) continue;
      const qty = Number(raw.stockQty ?? raw.stock_qty ?? 0);
      const mrp = Number(raw.mrp || 0);
      const salePrice = Number(raw.salePrice ?? raw.sale_price ?? mrp);

      let medicine = await this.medicineRepository
        .createQueryBuilder('m')
        .where('LOWER(m.name) = LOWER(:name)', { name })
        .getOne();

      if (!medicine) {
        medicine = this.medicineRepository.create({
          name,
          form: raw.form || 'Tablet',
          packingSize: raw.packingSize || '1 Strip',
          status: 'ACTIVE',
          isPrescriptionRequired: false,
          isColdChainRequired: false,
        });
        medicine = await this.medicineRepository.save(medicine);
      }

      let inv = await this.storeInventoryRepository.findOne({
        where: { store: { id: storeId }, medicine: { id: medicine.id } },
      });

      if (!inv) {
        inv = this.storeInventoryRepository.create({
          store,
          medicine,
          margItemCode: code,
          stockQty: qty,
          mrp,
          salePrice,
          isAvailable: qty > 0,
          lastSyncedAt: new Date(),
        });
      } else {
        inv.stockQty = qty;
        inv.mrp = mrp || inv.mrp;
        inv.salePrice = salePrice || inv.salePrice;
        inv.isAvailable = qty > 0;
        inv.lastSyncedAt = new Date();
      }
      const savedInv = await this.storeInventoryRepository.save(inv);

      let batch = await this.batchRepository.findOne({
        where: { storeInventory: { id: savedInv.id } },
      });
      if (!batch && qty > 0) {
        batch = this.batchRepository.create({
          storeInventory: savedInv,
          batchNumber: `ERP-${code}-${new Date().getFullYear()}`,
          expiryDate: new Date('2028-12-31'),
          stockQty: qty,
          status: 'AVAILABLE',
        });
        await this.batchRepository.save(batch);
      } else if (batch) {
        batch.stockQty = qty;
        await this.batchRepository.save(batch);
      }

      syncedCount++;
    }

    return {
      success: true,
      storeId,
      softwareType: store.softwareType,
      syncedCount,
      message: `${syncedCount} medicine(s) synced and marked available.`,
    };
  }
}
