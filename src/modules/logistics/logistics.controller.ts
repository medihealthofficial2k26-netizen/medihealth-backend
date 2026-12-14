import { Controller, Get, Post, Put, Body, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { LogisticsService } from './logistics.service';
import {
  RegisterAgentDto,
  UpdateAgentLocationDto,
  AssignDeliveryDto,
  UpdateDeliveryStatusDto,
  UpdateMyAgentStatusDto,
  ColdChainLogDto,
} from './dto/logistics.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.LOGISTICS)
@ApiBearerAuth('access-token')
@Controller('logistics')
export class LogisticsController {
  constructor(private logisticsService: LogisticsService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT', 'LOGISTICS')
  @Get('my/profile')
  @ApiOperation({ summary: 'Get signed-in delivery partner profile and earnings stats' })
  getMyProfile(@CurrentUser() user: { id: string }) {
    return this.logisticsService.getMyAgentProfile(user.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT', 'LOGISTICS')
  @Put('my/status')
  @ApiOperation({ summary: 'Update delivery partner online/offline status and GPS' })
  updateMyStatus(@CurrentUser() user: { id: string }, @Body() body: UpdateMyAgentStatusDto) {
    return this.logisticsService.updateMyAgentStatus(user.id, body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT', 'LOGISTICS')
  @Get('my/deliveries')
  @ApiOperation({ summary: 'List deliveries assigned to the signed-in delivery partner' })
  getMyDeliveries(@CurrentUser() user: { id: string }) {
    return this.logisticsService.getMyDeliveries(user.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT', 'LOGISTICS', 'ADMIN')
  @Put('my/deliveries/:deliveryId/status')
  @ApiOperation({ summary: 'Update assigned delivery status (with optional OTP / failure reason / GPS)' })
  updateMyDeliveryStatus(
    @CurrentUser() user: { id: string; roles?: string[] },
    @Param('deliveryId') deliveryId: string,
    @Body() body: UpdateDeliveryStatusDto,
  ) {
    const isAdmin = (user.roles || []).includes('ADMIN');
    return this.logisticsService.updateDeliveryStatus(
      deliveryId,
      body.status,
      body.latitude,
      body.longitude,
      {
        userId: user.id,
        isAdmin,
        failedReason: body.failedReason,
        otp: body.otp,
      },
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT', 'LOGISTICS')
  @Post('agents/register')
  @ApiOperation({ summary: 'Register as delivery agent' })
  registerAgent(@CurrentUser() user: { id: string }, @Body() body: RegisterAgentDto) {
    return this.logisticsService.registerAgent(
      user.id,
      body.vehicleType,
      body.vehicleNumber,
      body.licenseNumber,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT', 'LOGISTICS')
  @Put('agents/:agentId/location')
  @ApiOperation({ summary: 'Update agent GPS location' })
  updateLocation(@Param('agentId') agentId: string, @Body() body: UpdateAgentLocationDto) {
    return this.logisticsService.updateLocation(agentId, body.latitude, body.longitude, body.heading);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'MERCHANT')
  @Post('deliveries/assign')
  @ApiOperation({ summary: 'Assign delivery agent to order' })
  assignDelivery(@Body() body: AssignDeliveryDto) {
    return this.logisticsService.assignDelivery(body.orderId, body.agentId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT', 'LOGISTICS')
  @Put('deliveries/:deliveryId/status')
  @ApiOperation({ summary: 'Update delivery status with optional GPS' })
  updateStatus(
    @CurrentUser() user: { id: string },
    @Param('deliveryId') deliveryId: string,
    @Body() body: UpdateDeliveryStatusDto,
  ) {
    return this.logisticsService.updateDeliveryStatus(
      deliveryId,
      body.status,
      body.latitude,
      body.longitude,
      {
        userId: user.id,
        failedReason: body.failedReason,
        otp: body.otp,
      },
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('DELIVERY_AGENT')
  @Post('deliveries/:deliveryId/cold-chain')
  @ApiOperation({ summary: 'Log cold-chain temperature check' })
  logColdChain(@Param('deliveryId') deliveryId: string, @Body() body: ColdChainLogDto) {
    return this.logisticsService.logColdChain(deliveryId, body.checkType, body.temperatureCelsius);
  }

  @UseGuards(JwtAuthGuard)
  @Get('deliveries/order/:orderId')
  @ApiOperation({ summary: 'Get delivery details for an order' })
  getByOrder(@Param('orderId') orderId: string) {
    return this.logisticsService.getDeliveryByOrder(orderId);
  }
}
