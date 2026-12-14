import { Controller, Post, Get, Put, Body, Param, Query, Req, BadRequestException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import {
  CheckoutDto,
  UpdateOrderStatusDto,
  CancelOrderDto,
  VerifyDeliveryOtpDto,
} from './dto/orders.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.ORDERS)
@Controller('orders')
export class OrdersController {
  constructor(private ordersService: OrdersService) {}

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('checkout')
  @ApiOperation({ summary: 'Place medicine or prescription order routed to Admin panel first' })
  async checkoutAuto(@Req() req: any, @Body() body: any) {
    if (!body.addressJson) {
      throw new BadRequestException('addressJson details are required.');
    }
    return this.ordersService.placeOrder(
      req.user?.id || null,
      body.storeId || null,
      body.items || [],
      body.addressJson,
      body.deliveryFee ?? 30,
      {
        patientName: body.patientName || body.addressJson?.recipientName,
        patientPhone: body.patientPhone || body.addressJson?.phone,
        prescriptionId: body.prescriptionId,
        prescriptionImageUrl: body.prescriptionImageUrl,
      },
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('checkout/:storeId')
  @ApiOperation({ summary: 'Place order routed to Admin panel first (pharmacy name stays hidden from customer)' })
  @ApiParam({ name: 'storeId', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  async checkout(
    @Req() req: any,
    @Param('storeId') storeId: string,
    @Body() body: any,
  ) {
    if (!body.items?.length || !body.addressJson) {
      throw new BadRequestException('Items array and addressJson details are required.');
    }
    return this.ordersService.placeOrder(
      req.user?.id || null,
      storeId,
      body.items,
      body.addressJson,
      body.deliveryFee ?? 30,
      {
        patientName: body.patientName || body.addressJson?.recipientName,
        patientPhone: body.patientPhone || body.addressJson?.phone,
        prescriptionId: body.prescriptionId,
        prescriptionImageUrl: body.prescriptionImageUrl,
      },
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('unavailable-request')
  @ApiOperation({ summary: 'Request unavailable medicine ("Order Now" button) — notifies Admin panel' })
  requestUnavailableMedicine(@Req() req: any, @Body() body: any) {
    return this.ordersService.requestUnavailableMedicine(req.user?.id || null, body);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Get('my')
  @ApiOperation({ summary: 'List customer orders (pharmacy name masked)' })
  listMyOrders(@Req() req: any, @Query('phone') phone?: string) {
    return this.ordersService.listUserOrders(req.user?.id || null, phone);
  }

  @Public()
  @Get(':orderId')
  @ApiOperation({ summary: 'Get order details with items (pharmacy name masked for customer)' })
  @ApiParam({ name: 'orderId', example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  getOrder(@Param('orderId') orderId: string) {
    return this.ordersService.getOrder(orderId, true);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Put(':orderId/status')
  @ApiOperation({ summary: 'Update order status (merchant/admin)' })
  updateStatus(
    @Param('orderId') orderId: string,
    @CurrentUser() user: { id: string },
    @Body() body: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(orderId, body.status, user.id, body.notes);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Put(':orderId/cancel')
  @ApiOperation({ summary: 'Cancel order and release stock reservations' })
  cancelOrder(@Param('orderId') orderId: string, @Body() body: CancelOrderDto) {
    return this.ordersService.cancelOrder(orderId, body.reason);
  }

  @Public()
  @Put('delivery/verify/:orderId')
  @ApiOperation({ summary: 'Verify 4-digit delivery OTP at doorstep' })
  async verifyOtp(@Param('orderId') orderId: string, @Body() body: VerifyDeliveryOtpDto) {
    return this.ordersService.verifyDeliveryOtp(orderId, body.otp);
  }
}
