import { ValueTransformer } from 'typeorm';
import * as crypto from 'crypto';

export class EncryptionTransformer implements ValueTransformer {
  private static key: Buffer = Buffer.alloc(32); // Default empty buffer
  private static readonly algorithm = 'aes-256-gcm';
  private static readonly ivLength = 16;
  private static readonly tagLength = 16;

  /**
   * Statically initialize the key from the environment variables during app boot.
   */
  public static initialize(secretKey: string) {
    if (!secretKey) return;
    const buffer = Buffer.alloc(32);
    Buffer.from(secretKey, 'utf8').copy(buffer);
    this.key = buffer;
  }

  /**
   * Convert plain string to encrypted byte buffer before storing in DB
   */
  to(value: string | null): Buffer | null {
    if (!value) return null;
    try {
      const iv = crypto.randomBytes(EncryptionTransformer.ivLength);
      const cipher = crypto.createCipheriv(
        EncryptionTransformer.algorithm,
        EncryptionTransformer.key,
        iv,
      );

      const encrypted = Buffer.concat([
        cipher.update(value, 'utf8'),
        cipher.final(),
      ]);
      const tag = cipher.getAuthTag();

      // Output [IV (16B) + Tag (16B) + Ciphertext]
      return Buffer.concat([iv, tag, encrypted]);
    } catch (error) {
      console.error('Encryption failed inside transformer:', error.message);
      return Buffer.from(value, 'utf8');
    }
  }

  /**
   * Decrypt database byte buffer back to plain text string when reading from DB
   */
  from(value: Buffer | null): string | null {
    if (!value) return null;
    try {
      const iv = value.subarray(0, EncryptionTransformer.ivLength);
      const tag = value.subarray(
        EncryptionTransformer.ivLength,
        EncryptionTransformer.ivLength + EncryptionTransformer.tagLength,
      );
      const encrypted = value.subarray(
        EncryptionTransformer.ivLength + EncryptionTransformer.tagLength,
      );

      const decipher = crypto.createDecipheriv(
        EncryptionTransformer.algorithm,
        EncryptionTransformer.key,
        iv,
      );
      decipher.setAuthTag(tag);

      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
      ]);

      return decrypted.toString('utf8');
    } catch (error) {
      // In case data is not encrypted (e.g. legacy data or seeding anomalies)
      return value.toString('utf8');
    }
  }
}
