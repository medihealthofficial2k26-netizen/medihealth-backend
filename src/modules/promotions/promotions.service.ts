import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThan } from 'typeorm';
import { Coupon } from './entities/coupon.entity';
import { UserCoupon } from './entities/user-coupon.entity';
import { Banner } from './entities/banner.entity';
import { ReviewRating } from './entities/review-rating.entity';

@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(Coupon) private couponRepository: Repository<Coupon>,
    @InjectRepository(UserCoupon) private userCouponRepository: Repository<UserCoupon>,
    @InjectRepository(Banner) private bannerRepository: Repository<Banner>,
    @InjectRepository(ReviewRating) private reviewRepository: Repository<ReviewRating>,
  ) {}

  async validateCoupon(code: string, userId: string, orderValue: number) {
    const coupon = await this.couponRepository.findOne({ where: { code, isActive: true } });
    if (!coupon) throw new BadRequestException('Invalid coupon code');

    const now = new Date();
    if (coupon.startsAt > now || coupon.expiresAt < now) {
      throw new BadRequestException('Coupon has expired or not yet active');
    }
    if (orderValue < Number(coupon.minOrderValue)) {
      throw new BadRequestException(`Minimum order value is ${coupon.minOrderValue}`);
    }

    const userUsage = await this.userCouponRepository.count({
      where: { user: { id: userId }, coupon: { id: coupon.id } },
    });
    if (userUsage >= coupon.usageLimitPerUser) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    let discount = 0;
    if (coupon.discountType === 'PERCENTAGE') {
      discount = (orderValue * Number(coupon.discountValue)) / 100;
    } else {
      discount = Number(coupon.discountValue);
    }
    if (coupon.maxDiscountAmount) {
      discount = Math.min(discount, Number(coupon.maxDiscountAmount));
    }

    return { coupon, discountAmount: discount };
  }

  async applyCoupon(userId: string, couponId: string, orderId: string) {
    const usage = this.userCouponRepository.create({
      user: { id: userId } as any,
      coupon: { id: couponId } as any,
      order: { id: orderId } as any,
    });
    return this.userCouponRepository.save(usage);
  }

  async getActiveBanners() {
    const today = new Date();
    return this.bannerRepository.find({
      where: { isActive: true },
      order: { displayOrder: 'ASC' },
    });
  }

  async submitReview(userId: string, orderId: string, storeId: string, rating: number, reviewText?: string) {
    if (rating < 1 || rating > 5) throw new BadRequestException('Rating must be between 1 and 5');
    const review = this.reviewRepository.create({
      user: { id: userId } as any,
      order: { id: orderId } as any,
      store: { id: storeId } as any,
      rating,
      reviewText,
    });
    return this.reviewRepository.save(review);
  }

  async createCoupon(dto: Partial<Coupon>) {
    const coupon = this.couponRepository.create(dto);
    return this.couponRepository.save(coupon);
  }
}
