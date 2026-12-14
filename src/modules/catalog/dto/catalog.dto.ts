import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class CatalogSearchQueryDto {
  @ApiProperty({ example: 'paracetamol', description: 'Medicine name or composition' })
  @IsString()
  @IsNotEmpty()
  q: string;

  @ApiProperty({ example: 22.5726, description: 'User latitude' })
  @Type(() => Number)
  @IsNumber()
  lat: number;

  @ApiProperty({ example: 88.3639, description: 'User longitude' })
  @Type(() => Number)
  @IsNumber()
  lng: number;

  @ApiPropertyOptional({ example: 5, description: 'Search radius in km (default 5)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(50)
  radius?: number;
}
