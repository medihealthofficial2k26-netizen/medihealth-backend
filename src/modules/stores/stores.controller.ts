import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { StoresService } from './stores.service';
import {
  CreateStoreDto,
  DeliveryConfigDto,
  SetOperatingHoursDto,
  StoreSettlementDto,
  MargSyncConfigDto,
} from './dto/stores.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.STORES)
@Controller('stores')
export class StoresController {
  constructor(private storesService: StoresService) { }

  @Public()
  @Get('nearby')
  @ApiOperation({ summary: 'Find approved pharmacies near location (within 10 km, names masked for privacy)' })
  @ApiQuery({ name: 'lat', example: 22.5726 })
  @ApiQuery({ name: 'lng', example: 88.3639 })
  @ApiQuery({ name: 'radius', required: false, example: 10 })
  findNearby(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('radius') radius?: string,
  ) {
    return this.storesService.findNearby(
      parseFloat(lat),
      parseFloat(lng),
      radius ? parseFloat(radius) : 10,
    );
  }

  @Public()
  @Post('partner-register')
  @ApiOperation({ summary: 'Partner pharmacy registration in West Bengal (store name, license, software API)' })
  partnerRegister(@Body() body: any) {
    return this.storesService.createStore(body);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get store details by ID' })
  @ApiParam({ name: 'id', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  findById(@Param('id') id: string) {
    return this.storesService.findById(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN', 'MERCHANT')
  @Post()
  @ApiOperation({ summary: 'Onboard a new pharmacy store' })
  createStore(@Body() dto: CreateStoreDto) {
    return this.storesService.createStore(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN')
  @Put(':id/approve')
  @ApiOperation({ summary: 'Approve pending store (Admin)' })
  approveStore(@Param('id') id: string) {
    return this.storesService.approveStore(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN', 'MERCHANT')
  @Put(':id/operating-hours')
  @ApiOperation({ summary: 'Set weekly operating hours' })
  setOperatingHours(@Param('id') id: string, @Body() dto: SetOperatingHoursDto) {
    return this.storesService.setOperatingHours(id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN', 'MERCHANT')
  @Put(':id/delivery-config')
  @ApiOperation({ summary: 'Configure delivery radius and fees' })
  setDeliveryConfig(@Param('id') id: string, @Body() dto: DeliveryConfigDto) {
    return this.storesService.setDeliveryConfig(id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN', 'MERCHANT')
  @Put(':id/settlement')
  @ApiOperation({ summary: 'Set bank settlement account' })
  setSettlement(@Param('id') id: string, @Body() dto: StoreSettlementDto) {
    return this.storesService.setSettlement(id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN')
  @Post(':id/marg-config')
  @ApiOperation({ summary: 'Create Marg ERP sync config with HMAC secret' })
  createMargConfig(@Param('id') id: string, @Body() body: MargSyncConfigDto) {
    return this.storesService.createMargSyncConfig(id, body.margClientId, body.secret);
  }
}
