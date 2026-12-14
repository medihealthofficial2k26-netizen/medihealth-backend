import { DocumentBuilder } from '@nestjs/swagger';

export const SWAGGER_TAGS = {
  AUTH: '1. Auth',
  CATALOG: '2. Catalog',
  STORES: '3. Stores',
  INVENTORY: '4. Inventory',
  ORDERS: '5. Orders',
  CART: '6. Cart',
  PAYMENTS: '7. Payments',
  PRESCRIPTIONS: '8. Prescriptions',
  LOGISTICS: '9. Logistics',
  PROMOTIONS: '10. Promotions',
  NOTIFICATIONS: '11. Notifications',
  HEALTHCARE: '12. Healthcare & Consultations',
  ADMIN: '13. Admin Portal',
  MERCHANT: '14. Merchant Portal',
} as const;

export function buildSwaggerConfig() {
  return new DocumentBuilder()
    .setTitle('MediHealth Pharmacy API')
    .setDescription(
      'Location-based pharmacy search, management & ordering platform.\n\n' +
        'Modules are grouped by domain. POST/PUT endpoints include example payloads.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', in: 'header' },
      'access-token',
    )
    .addTag(SWAGGER_TAGS.AUTH, 'OTP login, registration, addresses, consent')
    .addTag(SWAGGER_TAGS.CATALOG, 'Medicine search by location')
    .addTag(SWAGGER_TAGS.STORES, 'Pharmacy onboarding, nearby stores, Marg config')
    .addTag(SWAGGER_TAGS.INVENTORY, 'Marg ERP sync, manual stock updates')
    .addTag(SWAGGER_TAGS.ORDERS, 'Checkout, status, delivery OTP')
    .addTag(SWAGGER_TAGS.CART, 'Shopping cart operations')
    .addTag(SWAGGER_TAGS.PAYMENTS, 'Gateways, wallet, refunds, splits')
    .addTag(SWAGGER_TAGS.PRESCRIPTIONS, 'Upload, review, digitize prescriptions')
    .addTag(SWAGGER_TAGS.LOGISTICS, 'Delivery agents, tracking, cold-chain')
    .addTag(SWAGGER_TAGS.PROMOTIONS, 'Coupons, banners, reviews')
    .addTag(SWAGGER_TAGS.NOTIFICATIONS, 'Support tickets')
    .addTag(SWAGGER_TAGS.HEALTHCARE, 'Doctor appointments, health packages, emergency SOS')
    .addTag(SWAGGER_TAGS.ADMIN, 'Platform administration, store approvals, system settings')
    .addTag(SWAGGER_TAGS.MERCHANT, 'Pharmacy store portal, Marg ERP sync, prescription reviews')
    .build();
}
