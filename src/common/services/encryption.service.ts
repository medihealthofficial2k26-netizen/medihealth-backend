import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

@Injectable()
export class EncryptionService {
  private readonly key: Buffer;
  private readonly algorithm = 'aes-256-gcm';
  private readonly ivLength = 16;
  private readonly tagLength = 16;

  constructor(private configService: ConfigService) {
    const rawKey = this.configService.get<string>('PII_ENCRYPTION_KEY') || 'supersecretkeymustbe32byteslong!';
    // Ensure the key is exactly 32 bytes for aes-256-gcm
    this.key = Buffer.alloc(32);
    Buffer.from(rawKey, 'utf8').copy(this.key);
  }

  /**
   * Encrypt plain text using AES-256-GCM
   * @param text string to encrypt
   * @returns concatenated Buffer of [iv + tag + encryptedContent]
   */
  encrypt(text: string): Buffer {
    if (!text) return null;
    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv(this.algorithm, this.key, iv);
    
    const encrypted = Buffer.concat([
      cipher.update(text, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    // Concatenate IV (16B) + Tag (16B) + Encrypted data
    return Buffer.concat([iv, tag, encrypted]);
  }

  /**
   * Decrypt buffer back to plain text
   * @param buffer binary database data containing [iv + tag + encryptedContent]
   * @returns original plain text
   */
  decrypt(buffer: Buffer): string {
    if (!buffer) return null;
    try {
      const iv = buffer.subarray(0, this.ivLength);
      const tag = buffer.subarray(this.ivLength, this.ivLength + this.tagLength);
      const encrypted = buffer.subarray(this.ivLength + this.tagLength);

      const decipher = crypto.createDecipheriv(this.algorithm, this.key, iv);
      decipher.setAuthTag(tag);

      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
      ]);

      return decrypted.toString('utf8');
    } catch (error) {
      console.error('Failed to decrypt data, returning raw buffer representation:', error.message);
      return buffer.toString('utf8');
    }
  }

  /**
   * Deterministic SHA-256 Hash for database searches (e.g. login lookup on phone_hash)
   * @param text string to hash
   * @returns hex string representation
   */
  hash(text: string): string {
    if (!text) return null;
    return crypto.createHash('sha256').update(text).digest('hex');
  }
}
