import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PromotionsService } from './promotions.service';
import { ValidateCouponDto, SubmitReviewDto, CreateCouponDto } from './dto/promotions.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.PROMOTIONS)
@Controller('promotions')
export class PromotionsController {
  constructor(private promotionsService: PromotionsService) {}

  @Public()
  @Get('banners')
  @ApiOperation({ summary: 'Get active promotional banners' })
  getBanners() {
    return this.promotionsService.getActiveBanners();
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('coupons/validate')
  @ApiOperation({ summary: 'Validate coupon code for order value' })
  validateCoupon(@CurrentUser() user: { id: string }, @Body() body: ValidateCouponDto) {
    return this.promotionsService.validateCoupon(body.code, user.id, body.orderValue);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('reviews')
  @ApiOperation({ summary: 'Submit store review after delivery' })
  submitReview(@CurrentUser() user: { id: string }, @Body() body: SubmitReviewDto) {
    return this.promotionsService.submitReview(
      user.id,
      body.orderId,
      body.storeId,
      body.rating,
      body.reviewText,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth('access-token')
  @Roles('ADMIN')
  @Post('coupons')
  @ApiOperation({ summary: 'Create new coupon (Admin)' })
  createCoupon(@Body() body: CreateCouponDto) {
    return this.promotionsService.createCoupon({
      ...body,
      startsAt: new Date(body.startsAt),
      expiresAt: new Date(body.expiresAt),
    });
  }
}
