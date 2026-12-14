import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class UploadPrescriptionDto {
  @ApiProperty({ example: 'https://cdn.medihealth.in/prescriptions/rx-2026-001.jpg' })
  @IsString()
  imageUrl: string;

  @ApiPropertyOptional({ example: 'Dr. Amit Sharma' })
  @IsOptional()
  @IsString()
  doctorName?: string;

  @ApiPropertyOptional({ example: 'Rahul Verma' })
  @IsOptional()
  @IsString()
  patientName?: string;
}

export class DigitizedPrescriptionItemDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @IsString()
  medicineId: string;

  @ApiPropertyOptional({ example: '1 tablet twice daily after food' })
  @IsOptional()
  @IsString()
  dosageInstruction?: string;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(1)
  quantityPrescribed: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber()
  refillsAllowed?: number;
}

export class ApprovePrescriptionDto {
  @ApiPropertyOptional({ example: 'WB-MCI-12345' })
  @IsOptional()
  @IsString()
  doctorLicenseNumber?: string;

  @ApiPropertyOptional({ example: 34 })
  @IsOptional()
  @IsNumber()
  patientAge?: number;

  @ApiPropertyOptional({ example: '2026-03-01' })
  @IsOptional()
  @IsString()
  prescribedDate?: string;

  @ApiPropertyOptional({ example: 7 })
  @IsOptional()
  @IsNumber()
  durationDays?: number;

  @ApiProperty({ type: [DigitizedPrescriptionItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DigitizedPrescriptionItemDto)
  items: DigitizedPrescriptionItemDto[];
}

export class RejectPrescriptionDto {
  @ApiProperty({ example: 1, description: 'ID from GET /prescriptions/rejection-reasons/list' })
  @IsNumber()
  rejectionReasonId: number;

  @ApiPropertyOptional({ example: 'Dosage does not match cart items' })
  @IsOptional()
  @IsString()
  customNotes?: string;
}

export class LinkOrderPrescriptionDto {
  @ApiProperty({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  @IsString()
  orderId: string;

  @ApiProperty({ example: 'c9bf9e57-1685-4c89-bafb-ff5af01c6409' })
  @IsString()
  prescriptionId: string;
}
