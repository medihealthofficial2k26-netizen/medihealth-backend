import { MigrationInterface, QueryRunner } from 'typeorm';

export class PharmacyOnboardingOwnerLink1700000000003 implements MigrationInterface {
  name = 'PharmacyOnboardingOwnerLink1700000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE stores
        ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_stores_owner_user_id ON stores(owner_user_id);
    `);

    await queryRunner.query(`
      ALTER TABLE store_documents
        ADD COLUMN IF NOT EXISTS notes TEXT;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE store_documents DROP COLUMN IF EXISTS notes;`);
    await queryRunner.query(`ALTER TABLE stores DROP COLUMN IF EXISTS owner_user_id;`);
  }
}
