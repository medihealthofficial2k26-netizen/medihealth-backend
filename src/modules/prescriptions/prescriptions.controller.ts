import { Controller, Get, Post, Put, Body, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { PrescriptionsService } from './prescriptions.service';
import {
  UploadPrescriptionDto,
  ApprovePrescriptionDto,
  RejectPrescriptionDto,
  LinkOrderPrescriptionDto,
} from './dto/prescriptions.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.PRESCRIPTIONS)
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private prescriptionsService: PrescriptionsService) {}

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('upload')
  @ApiOperation({ summary: 'Upload prescription image (customer)' })
  upload(@CurrentUser() user: { id: string }, @Body() body: UploadPrescriptionDto) {
    return this.prescriptionsService.upload(user.id, body.imageUrl, body.doctorName, body.patientName);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN', 'MERCHANT')
  @Get('pending')
  @ApiOperation({ summary: 'List prescriptions pending pharmacist review' })
  listPending() {
    return this.prescriptionsService.listPending();
  }

  @Public()
  @Get('rejection-reasons/list')
  @ApiOperation({ summary: 'Get predefined prescription rejection reasons' })
  getRejectionReasons() {
    return this.prescriptionsService.getRejectionReasons();
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Get(':id')
  @ApiOperation({ summary: 'Get prescription by ID' })
  getById(@Param('id') id: string) {
    return this.prescriptionsService.getById(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN', 'MERCHANT')
  @Put(':id/approve')
  @ApiOperation({ summary: 'Approve and digitize prescription' })
  approve(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
    @Body() body: ApprovePrescriptionDto,
  ) {
    return this.prescriptionsService.approve(id, user.id, body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN', 'MERCHANT')
  @Put(':id/reject')
  @ApiOperation({ summary: 'Reject prescription with reason (cancels linked order)' })
  reject(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
    @Body() body: RejectPrescriptionDto,
  ) {
    return this.prescriptionsService.reject(id, user.id, body.rejectionReasonId, body.customNotes);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('link-order')
  @ApiOperation({ summary: 'Link prescription to an order' })
  linkToOrder(@Body() body: LinkOrderPrescriptionDto) {
    return this.prescriptionsService.linkToOrder(body.orderId, body.prescriptionId);
  }
}
