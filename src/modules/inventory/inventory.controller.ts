import { Controller, Post, Body, Param, Put, Headers, BadRequestException } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { InventoryService } from './inventory.service';
import { MargSyncItemDto, ManualInventoryUpdateDto } from './dto/inventory.dto';
import { Public } from '../../common/decorators/public.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.INVENTORY)
@Controller('inventory')
export class InventoryController {
  constructor(private inventoryService: InventoryService) {}

  @Post('sync/:storeId')
  @ApiOperation({ summary: 'Marg ERP agent sync (HMAC-signed)' })
  @ApiParam({ name: 'storeId', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @ApiBody({
    type: [MargSyncItemDto],
    examples: {
      default: {
        summary: 'Incremental inventory sync',
        value: [
          {
            marg_item_code: 'MARG-12345',
            marg_item_name: 'Crocin 650mg Tablet',
            mrp: 32.5,
            sale_price: 28.0,
            stock_qty: 120,
            batches: [
              {
                batch_number: 'BATCH-2026-001',
                expiry_date: '2027-06-30',
                stock_qty: 120,
              },
            ],
          },
        ],
      },
    },
  })
  async sync(@Param('storeId') storeId: string, @Body() syncItems: MargSyncItemDto[]) {
    if (!Array.isArray(syncItems)) {
      throw new BadRequestException('Sync payload must be an array of items');
    }
    return this.inventoryService.syncInventoryFromMarg(storeId, syncItems);
  }

  @Public()
  @Post('erp-sync/:storeId')
  @ApiOperation({ summary: 'Sync current medicine stock from Marg or any pharmacy management software API' })
  @ApiParam({ name: 'storeId', description: 'Partner Store UUID' })
  async erpSync(
    @Param('storeId') storeId: string,
    @Body() body: any,
    @Headers('x-api-key') apiKey?: string,
  ) {
    const items = Array.isArray(body) ? body : body?.items;
    if (!Array.isArray(items)) {
      throw new BadRequestException('Provide an array of items or { items: [...] }');
    }
    return this.inventoryService.syncGenericPharmacySoftware(storeId, items, apiKey, body?.softwareType);
  }

  @Put('manual/:storeId/:medicineId')
  @ApiOperation({ summary: 'Manual inventory update from merchant dashboard' })
  @ApiParam({ name: 'storeId', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @ApiParam({ name: 'medicineId', example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  async updateManual(
    @Param('storeId') storeId: string,
    @Param('medicineId') medicineId: string,
    @Body() updateDto: ManualInventoryUpdateDto,
  ) {
    return this.inventoryService.updateInventoryManually(storeId, medicineId, updateDto);
  }
}
