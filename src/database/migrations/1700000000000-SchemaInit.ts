import { MigrationInterface, QueryRunner } from 'typeorm';

export class SchemaInit1700000000000 implements MigrationInterface {
  name = 'SchemaInit1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Enable spatial coordinates and fuzzy text matching extensions
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS postgis;`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);

    // DOMAIN 1: AUTHENTICATION, ROLES & SECURITY
    await queryRunner.query(`
      CREATE TABLE roles (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) UNIQUE NOT NULL,
        description TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE permissions (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) UNIQUE NOT NULL,
        module_name VARCHAR(50) NOT NULL,
        description TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        first_name BYTEA NOT NULL,
        last_name BYTEA,
        email BYTEA UNIQUE,
        phone BYTEA UNIQUE NOT NULL,
        phone_hash VARCHAR(64) UNIQUE NOT NULL,
        email_hash VARCHAR(64) UNIQUE,
        password_hash VARCHAR(255),
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE user_roles (
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        role_id INTEGER REFERENCES roles(id) ON DELETE CASCADE,
        PRIMARY KEY (user_id, role_id)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE role_permissions (
        role_id INTEGER REFERENCES roles(id) ON DELETE CASCADE,
        permission_id INTEGER REFERENCES permissions(id) ON DELETE CASCADE,
        PRIMARY KEY (role_id, permission_id)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE user_addresses (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        label VARCHAR(50) DEFAULT 'Home',
        address_line1 BYTEA NOT NULL,
        address_line2 BYTEA,
        landmark VARCHAR(100),
        city VARCHAR(50) NOT NULL,
        state VARCHAR(50) NOT NULL,
        pin_code VARCHAR(10) NOT NULL,
        country VARCHAR(50) DEFAULT 'India',
        latitude DECIMAL(9,6) NOT NULL,
        longitude DECIMAL(9,6) NOT NULL,
        geolocation GEOGRAPHY(Point, 4326),
        is_default BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE user_otps (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        phone_hash VARCHAR(64) NOT NULL,
        otp_code VARCHAR(6) NOT NULL,
        purpose VARCHAR(30) NOT NULL,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        is_verified BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE user_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        token VARCHAR(500) UNIQUE NOT NULL,
        device_info TEXT,
        ip_address VARCHAR(45),
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE consent_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        consent_type VARCHAR(50) NOT NULL,
        ip_address VARCHAR(45) NOT NULL,
        consent_given BOOLEAN DEFAULT TRUE,
        granted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        revoked_at TIMESTAMP WITH TIME ZONE
      );
    `);

    // DOMAIN 2: PARTNER STORES & ERP SYNC CONFIGS
    await queryRunner.query(`
      CREATE TABLE stores (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(150) NOT NULL,
        license_number VARCHAR(100) UNIQUE NOT NULL,
        owner_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        phone VARCHAR(15) UNIQUE NOT NULL,
        address TEXT NOT NULL,
        city VARCHAR(50) NOT NULL,
        state VARCHAR(50) NOT NULL,
        pin_code VARCHAR(10) NOT NULL,
        latitude DECIMAL(9,6) NOT NULL,
        longitude DECIMAL(9,6) NOT NULL,
        geolocation GEOGRAPHY(Point, 4326) NOT NULL,
        rating DECIMAL(2,1) DEFAULT 0.0,
        commission_percentage DECIMAL(5,2) DEFAULT 10.00,
        status VARCHAR(30) DEFAULT 'PENDING',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE store_operating_hours (
        id SERIAL PRIMARY KEY,
        store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
        day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
        open_time TIME NOT NULL,
        close_time TIME NOT NULL,
        is_closed BOOLEAN DEFAULT FALSE,
        UNIQUE(store_id, day_of_week)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE store_documents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
        document_type VARCHAR(50) NOT NULL,
        document_url TEXT NOT NULL,
        expiry_date DATE,
        verification_status VARCHAR(30) DEFAULT 'PENDING',
        verified_by UUID REFERENCES users(id),
        verified_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE store_settlements (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID UNIQUE REFERENCES stores(id) ON DELETE CASCADE,
        bank_name VARCHAR(100) NOT NULL,
        account_number VARCHAR(50) NOT NULL,
        ifsc_code VARCHAR(20) NOT NULL,
        account_holder_name VARCHAR(100) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE store_delivery_configs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID UNIQUE REFERENCES stores(id) ON DELETE CASCADE,
        max_delivery_radius_km DECIMAL(5,2) DEFAULT 5.0,
        min_order_amount DECIMAL(10,2) DEFAULT 0.00,
        free_delivery_threshold DECIMAL(10,2),
        default_delivery_fee DECIMAL(10,2) DEFAULT 30.00,
        default_est_delivery_time_mins INTEGER DEFAULT 30,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE marg_sync_configs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID UNIQUE REFERENCES stores(id) ON DELETE CASCADE,
        marg_client_id VARCHAR(100) UNIQUE NOT NULL,
        auth_token_hash VARCHAR(255) NOT NULL,
        sync_interval_mins INTEGER DEFAULT 15,
        last_sync_time TIMESTAMP WITH TIME ZONE,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE marg_sync_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
        sync_type VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL,
        records_synced INTEGER DEFAULT 0,
        error_message TEXT,
        started_at TIMESTAMP WITH TIME ZONE NOT NULL,
        completed_at TIMESTAMP WITH TIME ZONE NOT NULL
      );
    `);

    // DOMAIN 3: CATALOG & DRUG SCHEDULING
    await queryRunner.query(`
      CREATE TABLE brands (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(150) UNIQUE NOT NULL,
        description TEXT,
        logo_url TEXT,
        status VARCHAR(20) DEFAULT 'ACTIVE',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE compositions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) UNIQUE NOT NULL,
        side_effects TEXT,
        warnings TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE therapeutic_classes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(100) UNIQUE NOT NULL,
        description TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE drug_schedules (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(50) UNIQUE NOT NULL,
        restriction_rules TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE medicines (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        composition_id UUID REFERENCES compositions(id) ON DELETE SET NULL,
        brand_id UUID REFERENCES brands(id) ON DELETE SET NULL,
        therapeutic_class_id UUID REFERENCES therapeutic_classes(id) ON DELETE SET NULL,
        drug_schedule_id UUID REFERENCES drug_schedules(id) ON DELETE SET NULL,
        description TEXT,
        packing_size VARCHAR(100) NOT NULL,
        form VARCHAR(50) NOT NULL,
        is_prescription_required BOOLEAN DEFAULT FALSE,
        is_cold_chain_required BOOLEAN DEFAULT FALSE,
        storage_condition VARCHAR(150),
        status VARCHAR(20) DEFAULT 'ACTIVE',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE medicine_images (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        medicine_id UUID REFERENCES medicines(id) ON DELETE CASCADE,
        image_url TEXT NOT NULL,
        is_primary BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE medicine_substitutes (
        medicine_id UUID REFERENCES medicines(id) ON DELETE CASCADE,
        substitute_id UUID REFERENCES medicines(id) ON DELETE CASCADE,
        similarity_score DECIMAL(3,2) NOT NULL CHECK (similarity_score BETWEEN 0.00 AND 1.00),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (medicine_id, substitute_id)
      );
    `);

    // DOMAIN 4: INVENTORY, BATCH & DOUBLE-ENTRY LEDGERS
    await queryRunner.query(`
      CREATE TABLE store_inventory (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
        medicine_id UUID REFERENCES medicines(id) ON DELETE CASCADE,
        marg_item_code VARCHAR(100) NOT NULL,
        rack_location VARCHAR(50),
        stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
        mrp DECIMAL(10,2) NOT NULL,
        sale_price DECIMAL(10,2) NOT NULL,
        is_available BOOLEAN DEFAULT TRUE,
        last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(store_id, medicine_id)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE inventory_batches (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_inventory_id UUID REFERENCES store_inventory(id) ON DELETE CASCADE,
        batch_number VARCHAR(100) NOT NULL,
        expiry_date DATE NOT NULL,
        stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
        status VARCHAR(30) DEFAULT 'AVAILABLE',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(store_inventory_id, batch_number)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE stock_ledger (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_inventory_id UUID REFERENCES store_inventory(id) ON DELETE CASCADE,
        batch_id UUID REFERENCES inventory_batches(id) ON DELETE SET NULL,
        qty_change INTEGER NOT NULL,
        movement_type VARCHAR(50) NOT NULL,
        reference_id VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE inventory_reservations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_inventory_id UUID REFERENCES store_inventory(id) ON DELETE CASCADE,
        batch_id UUID REFERENCES inventory_batches(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        reserved_qty INTEGER NOT NULL CHECK (reserved_qty > 0),
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        is_released BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE marg_item_mappings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
        marg_item_code VARCHAR(100) NOT NULL,
        marg_item_name VARCHAR(255) NOT NULL,
        mapped_medicine_id UUID REFERENCES medicines(id) ON DELETE SET NULL,
        mapping_status VARCHAR(30) DEFAULT 'UNMAPPED',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(store_id, marg_item_code)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE price_history (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_inventory_id UUID REFERENCES store_inventory(id) ON DELETE CASCADE,
        old_mrp DECIMAL(10,2),
        new_mrp DECIMAL(10,2) NOT NULL,
        old_sale_price DECIMAL(10,2),
        new_sale_price DECIMAL(10,2) NOT NULL,
        changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE stock_alerts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
        medicine_id UUID REFERENCES medicines(id) ON DELETE CASCADE,
        threshold_qty INTEGER NOT NULL DEFAULT 5,
        current_qty INTEGER NOT NULL,
        is_dismissed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // DOMAIN 5: CARTS, ORDERS & OTP SECURITY
    await queryRunner.query(`
      CREATE TABLE carts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        store_id UUID REFERENCES stores(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE cart_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        cart_id UUID REFERENCES carts(id) ON DELETE CASCADE,
        medicine_id UUID REFERENCES medicines(id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(cart_id, medicine_id)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_number VARCHAR(50) UNIQUE NOT NULL,
        user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
        store_id UUID REFERENCES stores(id) ON DELETE RESTRICT,
        shipping_address_id UUID REFERENCES user_addresses(id) ON DELETE RESTRICT,
        address_json JSONB NOT NULL,
        subtotal DECIMAL(10,2) NOT NULL,
        discount_amount DECIMAL(10,2) DEFAULT 0.00,
        delivery_fee DECIMAL(10,2) NOT NULL,
        tax_amount DECIMAL(10,2) DEFAULT 0.00,
        total_amount DECIMAL(10,2) NOT NULL,
        payment_status VARCHAR(30) DEFAULT 'PENDING',
        order_status VARCHAR(30) DEFAULT 'PLACED',
        prescription_status VARCHAR(30) DEFAULT 'NOT_REQUIRED',
        delivery_agent_id UUID,
        est_delivery_time TIMESTAMP WITH TIME ZONE,
        actual_delivery_time TIMESTAMP WITH TIME ZONE,
        cancellation_reason TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE order_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
        medicine_id UUID REFERENCES medicines(id) ON DELETE RESTRICT,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        mrp DECIMAL(10,2) NOT NULL,
        unit_price DECIMAL(10,2) NOT NULL,
        total_price DECIMAL(10,2) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE order_status_history (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
        status VARCHAR(30) NOT NULL,
        notes TEXT,
        changed_by UUID REFERENCES users(id),
        changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE order_otps (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
        otp_code VARCHAR(4) NOT NULL,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        is_verified BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // DOMAIN 6: PRESCRIPTIONS & DIGITIZATION WORKFLOWS
    await queryRunner.query(`
      CREATE TABLE prescriptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        prescription_image_url TEXT NOT NULL,
        doctor_name VARCHAR(150),
        patient_name VARCHAR(100),
        upload_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        status VARCHAR(30) DEFAULT 'PENDING',
        reviewed_by UUID REFERENCES users(id),
        reviewed_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE prescription_rejection_reasons (
        id SERIAL PRIMARY KEY,
        reason_code VARCHAR(50) UNIQUE NOT NULL,
        reason_text TEXT NOT NULL
      );
    `);

    await queryRunner.query(`
      CREATE TABLE prescription_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        prescription_id UUID REFERENCES prescriptions(id) ON DELETE CASCADE,
        reviewer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
        rejection_reason_id INTEGER REFERENCES prescription_rejection_reasons(id),
        custom_notes TEXT,
        reviewed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE digitized_prescriptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        prescription_id UUID UNIQUE REFERENCES prescriptions(id) ON DELETE CASCADE,
        doctor_license_number VARCHAR(100),
        patient_age INTEGER,
        prescribed_date DATE,
        duration_days INTEGER,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE digitized_prescription_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        digitized_prescription_id UUID REFERENCES digitized_prescriptions(id) ON DELETE CASCADE,
        medicine_id UUID REFERENCES medicines(id),
        dosage_instruction VARCHAR(150),
        quantity_prescribed INTEGER NOT NULL,
        refills_allowed INTEGER DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE prescription_refills (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        digitized_prescription_item_id UUID REFERENCES digitized_prescription_items(id) ON DELETE CASCADE,
        order_id UUID REFERENCES orders(id),
        refilled_qty INTEGER NOT NULL,
        refilled_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE order_prescriptions (
        order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
        prescription_id UUID REFERENCES prescriptions(id) ON DELETE CASCADE,
        PRIMARY KEY (order_id, prescription_id)
      );
    `);

    // DOMAIN 7: PAYMENTS, ESCROWS, WALLETS & INVOICING
    await queryRunner.query(`
      CREATE TABLE payment_gateways (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) UNIQUE NOT NULL,
        api_endpoint TEXT,
        config_params JSONB,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE payments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
        gateway_id INTEGER REFERENCES payment_gateways(id) ON DELETE RESTRICT,
        gateway_payment_id VARCHAR(100),
        payment_method VARCHAR(50) NOT NULL,
        amount DECIMAL(10,2) NOT NULL,
        status VARCHAR(30) DEFAULT 'PENDING',
        gateway_response JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE payment_splits (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        payment_id UUID REFERENCES payments(id) ON DELETE CASCADE,
        store_id UUID REFERENCES stores(id) ON DELETE RESTRICT,
        store_amount DECIMAL(10,2) NOT NULL,
        platform_commission DECIMAL(10,2) NOT NULL,
        split_reference_id VARCHAR(100),
        status VARCHAR(30) DEFAULT 'PENDING',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE refunds (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        payment_id UUID REFERENCES payments(id) ON DELETE RESTRICT,
        gateway_refund_id VARCHAR(100),
        amount DECIMAL(10,2) NOT NULL,
        status VARCHAR(30) DEFAULT 'PENDING',
        reason TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE user_wallets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        balance DECIMAL(10,2) DEFAULT 0.00 CHECK (balance >= 0.00),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE wallet_transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        wallet_id UUID REFERENCES user_wallets(id) ON DELETE CASCADE,
        amount DECIMAL(10,2) NOT NULL,
        transaction_type VARCHAR(50) NOT NULL,
        reference_id VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE invoices (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
        invoice_number VARCHAR(50) UNIQUE NOT NULL,
        invoice_type VARCHAR(30) DEFAULT 'CUSTOMER_TAX',
        pdf_url TEXT NOT NULL,
        subtotal DECIMAL(10,2) NOT NULL,
        tax_amount DECIMAL(10,2) NOT NULL,
        discount_amount DECIMAL(10,2) DEFAULT 0.00,
        total_amount DECIMAL(10,2) NOT NULL,
        generated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE store_transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID REFERENCES stores(id) ON DELETE RESTRICT,
        transaction_type VARCHAR(50) NOT NULL,
        amount DECIMAL(10,2) NOT NULL,
        order_id UUID REFERENCES orders(id),
        reference_id VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE store_payouts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        store_id UUID REFERENCES stores(id) ON DELETE RESTRICT,
        amount DECIMAL(10,2) NOT NULL,
        settlement_account_id UUID REFERENCES store_settlements(id),
        status VARCHAR(30) DEFAULT 'PENDING',
        processed_at TIMESTAMP WITH TIME ZONE,
        bank_reference_number VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // DOMAIN 8: LOGISTICS, COLD-CHAIN & TRACKING
    await queryRunner.query(`
      CREATE TABLE delivery_agents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        vehicle_type VARCHAR(50) NOT NULL,
        vehicle_number VARCHAR(50),
        driving_license_number VARCHAR(50),
        status VARCHAR(30) DEFAULT 'OFFLINE',
        rating DECIMAL(2,1) DEFAULT 5.0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE delivery_agent_locations (
        delivery_agent_id UUID PRIMARY KEY REFERENCES delivery_agents(id) ON DELETE CASCADE,
        latitude DECIMAL(9,6) NOT NULL,
        longitude DECIMAL(9,6) NOT NULL,
        geolocation GEOGRAPHY(Point, 4326) NOT NULL,
        heading DECIMAL(5,2),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE deliveries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
        delivery_agent_id UUID REFERENCES delivery_agents(id) ON DELETE RESTRICT,
        pickup_time TIMESTAMP WITH TIME ZONE,
        delivery_time TIMESTAMP WITH TIME ZONE,
        estimated_distance_km DECIMAL(5,2),
        actual_distance_km DECIMAL(5,2),
        delivery_fee_earned DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        status VARCHAR(30) DEFAULT 'ASSIGNED',
        failed_reason TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE delivery_status_history (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        delivery_id UUID REFERENCES deliveries(id) ON DELETE CASCADE,
        status VARCHAR(30) NOT NULL,
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE delivery_cold_chain_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        delivery_id UUID REFERENCES deliveries(id) ON DELETE CASCADE,
        check_type VARCHAR(30) NOT NULL,
        temperature_celsius DECIMAL(4,2) NOT NULL,
        logged_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE delivery_payouts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        delivery_agent_id UUID REFERENCES delivery_agents(id) ON DELETE RESTRICT,
        amount DECIMAL(10,2) NOT NULL,
        status VARCHAR(30) DEFAULT 'PENDING',
        paid_at TIMESTAMP WITH TIME ZONE,
        transaction_reference VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // DOMAIN 9: PROMOTIONS & MARKETING
    await queryRunner.query(`
      CREATE TABLE coupons (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(50) UNIQUE NOT NULL,
        discount_type VARCHAR(20) NOT NULL,
        discount_value DECIMAL(10,2) NOT NULL,
        min_order_value DECIMAL(10,2) DEFAULT 0.00,
        max_discount_amount DECIMAL(10,2),
        starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        usage_limit_per_user INTEGER DEFAULT 1,
        usage_limit_total INTEGER,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE user_coupons (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        coupon_id UUID REFERENCES coupons(id) ON DELETE CASCADE,
        order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
        used_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, coupon_id, order_id)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE banners (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(150),
        image_url TEXT NOT NULL,
        redirect_type VARCHAR(50) NOT NULL,
        redirect_value VARCHAR(255),
        display_order INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        start_date DATE,
        end_date DATE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE reviews_ratings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        order_id UUID UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
        store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        review_text TEXT,
        is_approved BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // DOMAIN 10: NOTIFICATIONS & SYSTEM AUDITS
    await queryRunner.query(`
      CREATE TABLE push_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(150) NOT NULL,
        body TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'PENDING',
        sent_at TIMESTAMP WITH TIME ZONE,
        error_message TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE support_tickets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
        order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
        subject VARCHAR(200) NOT NULL,
        status VARCHAR(30) DEFAULT 'OPEN',
        priority VARCHAR(20) DEFAULT 'MEDIUM',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE ticket_conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_id UUID REFERENCES support_tickets(id) ON DELETE CASCADE,
        sender_id UUID REFERENCES users(id) ON DELETE RESTRICT,
        message TEXT NOT NULL,
        attachments_json JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE audit_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        action VARCHAR(100) NOT NULL,
        module VARCHAR(50) NOT NULL,
        details JSONB,
        ip_address VARCHAR(45),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE system_settings (
        key VARCHAR(100) PRIMARY KEY,
        value TEXT NOT NULL,
        description TEXT,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // SPATIAL & SEARCH TRGM INDEXES
    await queryRunner.query(`CREATE INDEX idx_stores_geolocation ON stores USING gist(geolocation);`);
    await queryRunner.query(`CREATE INDEX idx_user_addresses_geolocation ON user_addresses USING gist(geolocation);`);
    await queryRunner.query(`CREATE INDEX idx_delivery_agent_locations_geolocation ON delivery_agent_locations USING gist(geolocation);`);
    await queryRunner.query(`CREATE INDEX idx_store_inventory_lookup ON store_inventory(store_id, medicine_id);`);
    await queryRunner.query(`CREATE INDEX idx_store_inventory_marg_code ON store_inventory(store_id, marg_item_code);`);
    await queryRunner.query(`CREATE INDEX idx_inventory_reservations_lookup ON inventory_reservations(store_inventory_id, expires_at) WHERE is_released = FALSE;`);
    await queryRunner.query(`CREATE INDEX idx_orders_status ON orders(order_status);`);
    await queryRunner.query(`CREATE INDEX idx_orders_user ON orders(user_id);`);
    await queryRunner.query(`CREATE INDEX idx_orders_store ON orders(store_id);`);
    await queryRunner.query(`CREATE INDEX idx_medicines_name_trgm ON medicines USING gin (name gin_trgm_ops);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop in reverse dependency order
    await queryRunner.query(`DROP TABLE IF EXISTS system_settings CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS audit_logs CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS ticket_conversations CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS support_tickets CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS push_notifications CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS reviews_ratings CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS banners CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_coupons CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS coupons CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS delivery_payouts CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS delivery_cold_chain_logs CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS delivery_status_history CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS deliveries CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS delivery_agent_locations CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS delivery_agents CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS store_payouts CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS store_transactions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS invoices CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS wallet_transactions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_wallets CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS refunds CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS payment_splits CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS payments CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS payment_gateways CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_prescriptions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS prescription_refills CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS digitized_prescription_items CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS digitized_prescriptions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS prescription_reviews CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS prescription_rejection_reasons CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS prescriptions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_otps CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_status_history CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_items CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS orders CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS cart_items CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS carts CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS stock_alerts CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS price_history CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS marg_item_mappings CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory_reservations CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS stock_ledger CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory_batches CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS store_inventory CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS medicine_substitutes CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS medicine_images CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS medicines CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS drug_schedules CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS therapeutic_classes CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS compositions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS brands CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS marg_sync_logs CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS marg_sync_configs CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS store_delivery_configs CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS store_settlements CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS store_documents CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS store_operating_hours CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS stores CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS consent_logs CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_sessions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_otps CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_addresses CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS role_permissions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_roles CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS users CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS permissions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS roles CASCADE;`);

    // Disable extensions
    await queryRunner.query(`DROP EXTENSION IF EXISTS pg_trgm;`);
    await queryRunner.query(`DROP EXTENSION IF EXISTS postgis;`);
  }
}
