import { Injectable, NestMiddleware, UnauthorizedException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class HmacMiddleware implements NestMiddleware {
  constructor(private configService: ConfigService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const clientId = req.header('X-Marg-Client-ID');
    const timestamp = req.header('X-Marg-Timestamp');
    const signature = req.header('X-Marg-Signature');

    if (!clientId || !timestamp || !signature) {
      throw new UnauthorizedException(
        'Missing required Marg authentication headers: X-Marg-Client-ID, X-Marg-Timestamp, or X-Marg-Signature',
      );
    }

    // Prevent replay attacks: Reject requests older than 5 minutes (300 seconds)
    const reqTimestamp = parseInt(timestamp, 10);
    const currentTimestamp = Math.floor(Date.now() / 1000);
    if (isNaN(reqTimestamp) || Math.abs(currentTimestamp - reqTimestamp) > 300) {
      throw new UnauthorizedException(
        'Request timestamp expired or invalid. Please check Agent system time.',
      );
    }

    // Verify HMAC-SHA256 Signature
    // In production, each client ID has its own unique secret loaded from the database table `marg_sync_configs`.
    // For demonstration/middleware setup, we load a global secret or base it on a rotated key.
    const secret = this.configService.get<string>('MARG_AGENT_HMAC_SECRET') || 'margsyncsecretkeyforhmacvalidation';
    
    // In Express, body parser must be executed before middleware to read raw body
    const rawBody = req.body ? JSON.stringify(req.body) : '';
    const payload = `${timestamp}.${rawBody}`;
    
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');

    if (signature !== expectedSignature) {
      throw new UnauthorizedException('HMAC validation failed. Signature mismatch.');
    }

    next();
  }
}
