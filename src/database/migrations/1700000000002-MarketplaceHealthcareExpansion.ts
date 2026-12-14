import { MigrationInterface, QueryRunner } from 'typeorm';

export class MarketplaceHealthcareExpansion1700000000002 implements MigrationInterface {
  name = 'MarketplaceHealthcareExpansion1700000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Stores software integration fields
    await queryRunner.query(`
      ALTER TABLE stores
        ADD COLUMN IF NOT EXISTS software_type VARCHAR(50) DEFAULT 'MARG',
        ADD COLUMN IF NOT EXISTS api_key VARCHAR(120),
        ADD COLUMN IF NOT EXISTS gst_number VARCHAR(40),
        ADD COLUMN IF NOT EXISTS district VARCHAR(100);
    `);

    // 2. Orders admin routing & pharmacy billing fields
    await queryRunner.query(`
      ALTER TABLE orders
        ALTER COLUMN user_id DROP NOT NULL,
        ALTER COLUMN store_id DROP NOT NULL,
        ADD COLUMN IF NOT EXISTS patient_name VARCHAR(120),
        ADD COLUMN IF NOT EXISTS patient_phone VARCHAR(30),
        ADD COLUMN IF NOT EXISTS prescription_id UUID,
        ADD COLUMN IF NOT EXISTS prescription_image_url TEXT,
        ADD COLUMN IF NOT EXISTS forwarded_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS forwarded_by_admin_id UUID,
        ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(80),
        ADD COLUMN IF NOT EXISTS invoice_generated_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS invoice_data_json JSONB;
    `);

    // 3. Unavailable medicine requests ("Order Now" when out of stock within 10km)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS unavailable_medicine_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        medicine_name VARCHAR(255) NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        patient_name VARCHAR(120),
        patient_phone VARCHAR(30),
        prescription_image_url TEXT,
        address TEXT,
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        notes TEXT,
        status VARCHAR(30) DEFAULT 'PENDING_ADMIN',
        assigned_store_id UUID,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4. Unified platform notifications (Admin, Pharmacy, Delivery, Providers, Patients)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS platform_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        recipient_type VARCHAR(40) NOT NULL,
        recipient_id UUID,
        category VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        message TEXT NOT NULL,
        reference_id UUID,
        metadata_json JSONB,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_platform_notifications_recipient ON platform_notifications(recipient_type, is_read);
    `);

    // 5. Doctors onboarding, West Bengal practice locations, and approval
    await queryRunner.query(`
      ALTER TABLE doctors
        ADD COLUMN IF NOT EXISTS affiliated_hospitals JSONB DEFAULT '[]',
        ADD COLUMN IF NOT EXISTS practice_locations JSONB DEFAULT '[]',
        ADD COLUMN IF NOT EXISTS city VARCHAR(100),
        ADD COLUMN IF NOT EXISTS district VARCHAR(100),
        ADD COLUMN IF NOT EXISTS state VARCHAR(80) DEFAULT 'West Bengal',
        ADD COLUMN IF NOT EXISTS latitude DECIMAL(9,6),
        ADD COLUMN IF NOT EXISTS longitude DECIMAL(9,6),
        ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
        ADD COLUMN IF NOT EXISTS email VARCHAR(120),
        ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255),
        ADD COLUMN IF NOT EXISTS certificate_url TEXT,
        ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'APPROVED',
        ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
    `);

    // 6. Doctor appointments ₹100 booking fee & Admin chamber/serial confirmation
    await queryRunner.query(`
      ALTER TABLE doctor_appointments
        ALTER COLUMN status TYPE VARCHAR(40),
        ALTER COLUMN status SET DEFAULT 'PENDING_ADMIN_CONFIRMATION',
        ADD COLUMN IF NOT EXISTS booking_fee DECIMAL(10,2) DEFAULT 100.00,
        ADD COLUMN IF NOT EXISTS confirmed_chamber TEXT,
        ADD COLUMN IF NOT EXISTS confirmed_hours VARCHAR(100),
        ADD COLUMN IF NOT EXISTS serial_number VARCHAR(40),
        ADD COLUMN IF NOT EXISTS admin_notes TEXT,
        ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP WITH TIME ZONE;
    `);

    // 7. Ambulance providers & emergency provider tracking
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ambulance_providers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_name VARCHAR(120) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        license_number VARCHAR(100) UNIQUE NOT NULL,
        vehicle_number VARCHAR(50),
        vehicle_type VARCHAR(30) DEFAULT 'OXYGEN',
        address TEXT,
        city VARCHAR(100) DEFAULT 'Kolkata',
        district VARCHAR(100),
        state VARCHAR(80) DEFAULT 'West Bengal',
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        is_available BOOLEAN DEFAULT TRUE,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE emergency_requests
        ADD COLUMN IF NOT EXISTS assigned_provider_id UUID,
        ADD COLUMN IF NOT EXISTS notified_provider_ids JSONB DEFAULT '[]';
    `);

    // 8. Pathological labs, software rates (30-40% discount), and blood test requests
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pathology_labs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(150) NOT NULL,
        license_number VARCHAR(100) UNIQUE NOT NULL,
        phone VARCHAR(30) NOT NULL,
        email VARCHAR(120),
        address TEXT NOT NULL,
        city VARCHAR(100) DEFAULT 'Kolkata',
        state VARCHAR(80) DEFAULT 'West Bengal',
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        software_name VARCHAR(80) DEFAULT 'LAB_SOFTWARE_API',
        api_key VARCHAR(120),
        discount_min_percent INTEGER DEFAULT 30,
        discount_max_percent INTEGER DEFAULT 40,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS lab_test_rates (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        lab_id UUID REFERENCES pathology_labs(id) ON DELETE CASCADE,
        test_code VARCHAR(60),
        test_name VARCHAR(180) NOT NULL,
        original_rate DECIMAL(10,2) NOT NULL,
        discount_percent INTEGER DEFAULT 35,
        discounted_rate DECIMAL(10,2) NOT NULL,
        sample_type VARCHAR(60) DEFAULT 'Blood',
        tat_hours INTEGER DEFAULT 24,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS blood_test_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        patient_name VARCHAR(120) NOT NULL,
        patient_phone VARCHAR(30) NOT NULL,
        patient_age INTEGER,
        collection_address TEXT NOT NULL,
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        prescription_image_url TEXT,
        requested_tests JSONB DEFAULT '[]',
        quotes_json JSONB DEFAULT '[]',
        selected_lab_id UUID,
        selected_lab_name VARCHAR(150),
        total_original_amount DECIMAL(10,2) DEFAULT 0,
        total_discounted_amount DECIMAL(10,2) DEFAULT 0,
        payment_status VARCHAR(20) DEFAULT 'PENDING',
        status VARCHAR(40) DEFAULT 'QUOTES_READY',
        collection_date DATE,
        collection_time_slot VARCHAR(50),
        collector_name VARCHAR(120),
        collector_phone VARCHAR(30),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 9. Diagnostic centers / hospitals / nursing homes & 20% discounted tests
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS diagnostic_centers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(160) NOT NULL,
        facility_type VARCHAR(40) DEFAULT 'DIAGNOSTIC_CENTER',
        license_number VARCHAR(100) UNIQUE NOT NULL,
        phone VARCHAR(30) NOT NULL,
        email VARCHAR(120),
        address TEXT NOT NULL,
        city VARCHAR(100) DEFAULT 'Kolkata',
        state VARCHAR(80) DEFAULT 'West Bengal',
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        software_type VARCHAR(80) DEFAULT 'HIS_LAB_API',
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS diagnostic_tests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        center_id UUID REFERENCES diagnostic_centers(id) ON DELETE CASCADE,
        test_name VARCHAR(180) NOT NULL,
        category VARCHAR(60) DEFAULT 'RADIOLOGY',
        description TEXT,
        original_rate DECIMAL(10,2) NOT NULL,
        discount_percent INTEGER DEFAULT 20,
        discounted_rate DECIMAL(10,2) NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS diagnostic_bookings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        center_id UUID REFERENCES diagnostic_centers(id) ON DELETE CASCADE,
        test_id UUID REFERENCES diagnostic_tests(id) ON DELETE CASCADE,
        patient_name VARCHAR(120) NOT NULL,
        patient_phone VARCHAR(30) NOT NULL,
        booking_date DATE NOT NULL,
        time_slot VARCHAR(50) DEFAULT '10:00 AM - 12:00 PM',
        original_amount DECIMAL(10,2) NOT NULL,
        discount_percent INTEGER DEFAULT 20,
        final_amount DECIMAL(10,2) NOT NULL,
        payment_status VARCHAR(20) DEFAULT 'PENDING',
        booking_status VARCHAR(30) DEFAULT 'BOOKED',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 10. Physiotherapists, Home Caretakers/Nurses, and Pharmacists
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS service_providers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_type VARCHAR(30) NOT NULL,
        name VARCHAR(120) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        email VARCHAR(120),
        qualifications VARCHAR(200) NOT NULL,
        license_number VARCHAR(100),
        fee_amount DECIMAL(10,2) NOT NULL,
        fee_period VARCHAR(30) DEFAULT 'PER_VISIT',
        advance_min DECIMAL(10,2) DEFAULT 0,
        advance_max DECIMAL(10,2) DEFAULT 0,
        photo_url TEXT,
        address TEXT NOT NULL,
        city VARCHAR(100) DEFAULT 'Kolkata',
        district VARCHAR(100),
        state VARCHAR(80) DEFAULT 'West Bengal',
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        is_available BOOLEAN DEFAULT TRUE,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS service_provider_bookings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_id UUID REFERENCES service_providers(id) ON DELETE SET NULL,
        provider_type VARCHAR(30) NOT NULL,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        patient_name VARCHAR(120) NOT NULL,
        patient_phone VARCHAR(30) NOT NULL,
        patient_address TEXT NOT NULL,
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        service_date DATE NOT NULL,
        notes TEXT,
        quoted_fee DECIMAL(10,2) DEFAULT 0,
        advance_paid DECIMAL(10,2) DEFAULT 0,
        payment_status VARCHAR(20) DEFAULT 'PENDING',
        booking_status VARCHAR(30) DEFAULT 'NOTIFIED',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS service_provider_bookings;`);
    await queryRunner.query(`DROP TABLE IF EXISTS service_providers;`);
    await queryRunner.query(`DROP TABLE IF EXISTS diagnostic_bookings;`);
    await queryRunner.query(`DROP TABLE IF EXISTS diagnostic_tests;`);
    await queryRunner.query(`DROP TABLE IF EXISTS diagnostic_centers;`);
    await queryRunner.query(`DROP TABLE IF EXISTS blood_test_requests;`);
    await queryRunner.query(`DROP TABLE IF EXISTS lab_test_rates;`);
    await queryRunner.query(`DROP TABLE IF EXISTS pathology_labs;`);
    await queryRunner.query(`DROP TABLE IF EXISTS ambulance_providers;`);
    await queryRunner.query(`DROP TABLE IF EXISTS platform_notifications;`);
    await queryRunner.query(`DROP TABLE IF EXISTS unavailable_medicine_requests;`);
  }
}
