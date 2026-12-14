import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

export class MargSyncBatchDto {
  @ApiProperty({ example: 'BATCH-2026-001' })
  @IsString()
  batch_number: string;

  @ApiProperty({ example: '2027-06-30' })
  @IsString()
  expiry_date: string;

  @ApiProperty({ example: 50 })
  @IsNumber()
  stock_qty: number;
}

export class MargSyncItemDto {
  @ApiProperty({ example: 'MARG-12345' })
  @IsString()
  marg_item_code: string;

  @ApiProperty({ example: 'Crocin 650mg Tablet' })
  @IsString()
  marg_item_name: string;

  @ApiProperty({ example: 32.5 })
  @IsNumber()
  mrp: number;

  @ApiProperty({ example: 28.0 })
  @IsNumber()
  sale_price: number;

  @ApiProperty({ example: 120 })
  @IsNumber()
  stock_qty: number;

  @ApiPropertyOptional({ type: [MargSyncBatchDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MargSyncBatchDto)
  batches?: MargSyncBatchDto[];
}

export class ManualInventoryUpdateDto {
  @ApiProperty({ example: 100 })
  @IsNumber()
  stockQty: number;

  @ApiProperty({ example: 35.0 })
  @IsNumber()
  mrp: number;

  @ApiProperty({ example: 30.0 })
  @IsNumber()
  salePrice: number;

  @ApiPropertyOptional({ example: 'Rack B, Shelf 2' })
  @IsOptional()
  @IsString()
  rackLocation?: string;
}
