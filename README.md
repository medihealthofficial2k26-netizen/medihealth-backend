# MediHealth Backend

Location-based pharmacy search, management, and ordering platform API.

## Prerequisites

- Node.js 18+
- PostgreSQL 14+ with **PostGIS** and **pg_trgm** extensions
- Redis (for BullMQ background jobs)

## Setup

```bash
cp .env.example .env
# Edit .env with your database credentials

npm install
npm run migration:run
npm run db:seed
npm run start:dev
```

## API

- Base URL: `http://localhost:3000/api/v1`
- Swagger docs: `http://localhost:3000/api/docs` (module-wise groups, example POST payloads)

### Swagger modules

| Tag | Module |
|-----|--------|
| 1. Auth | OTP, login, addresses |
| 2. Catalog | Medicine search |
| 3. Stores | Pharmacy onboarding |
| 4. Inventory | Marg sync |
| 5. Orders | Checkout, status |
| 6. Cart | Cart operations |
| 7. Payments | Wallet, gateways |
| 8. Prescriptions | Rx workflow |
| 9. Logistics | Delivery tracking |
| 10. Promotions | Coupons, reviews |
| 11. Notifications | Support tickets |

Click **Authorize** in Swagger and paste `Bearer <your-jwt-token>` after login.

## Domain Routes

| Domain | Prefix |
|--------|--------|
| Auth | `/api/v1/auth/*` |
| Catalog | `/api/v1/catalog/*` |
| Stores | `/api/v1/stores/*` |
| Inventory | `/api/v1/inventory/*` |
| Orders & Cart | `/api/v1/orders/*` |
| Payments | `/api/v1/payments/*` |
| Prescriptions | `/api/v1/prescriptions/*` |
| Logistics | `/api/v1/logistics/*` |
| Promotions | `/api/v1/promotions/*` |
| Notifications | `/api/v1/notifications/*` |

## Database

67 tables across 10 domains in a single migration (`1700000000000-SchemaInit`).

```bash
npm run migration:run    # Apply migrations
npm run migration:revert # Revert last migration
npm run db:seed          # Seed roles, admin user, gateways
```

## Default Admin (after seed)

- Phone: `+919999999999`
- Password: `admin123`
