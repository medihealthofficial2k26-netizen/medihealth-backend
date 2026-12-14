import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CartService } from './cart.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto/orders.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.CART)
@ApiBearerAuth('access-token')
@Controller('orders/cart')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER', 'DELIVERY_AGENT', 'LOGISTICS')
export class CartController {
  constructor(private cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Get cart with items' })
  getCart(@CurrentUser() user: { id: string }) {
    return this.cartService.getCartWithItems(user.id);
  }

  @Put('store/:storeId')
  @ApiOperation({ summary: 'Set pharmacy store for cart' })
  @ApiParam({ name: 'storeId', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  setStore(@CurrentUser() user: { id: string }, @Param('storeId') storeId: string) {
    return this.cartService.setStore(user.id, storeId);
  }

  @Post('items')
  @ApiOperation({ summary: 'Add medicine to cart' })
  addItem(@CurrentUser() user: { id: string }, @Body() body: AddCartItemDto) {
    return this.cartService.addItem(user.id, body.medicineId, body.quantity);
  }

  @Put('items/:medicineId')
  @ApiOperation({ summary: 'Update cart item quantity' })
  updateItem(
    @CurrentUser() user: { id: string },
    @Param('medicineId') medicineId: string,
    @Body() body: UpdateCartItemDto,
  ) {
    return this.cartService.updateItemQuantity(user.id, medicineId, body.quantity);
  }

  @Delete('items/:medicineId')
  @ApiOperation({ summary: 'Remove item from cart' })
  removeItem(@CurrentUser() user: { id: string }, @Param('medicineId') medicineId: string) {
    return this.cartService.removeItem(user.id, medicineId);
  }

  @Delete()
  @ApiOperation({ summary: 'Clear all cart items' })
  clearCart(@CurrentUser() user: { id: string }) {
    return this.cartService.clearCart(user.id);
  }
}
