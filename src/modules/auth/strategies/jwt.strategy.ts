import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { Request } from 'express';
import { User } from '../entities/user.entity';
import { UserSession } from '../entities/user-session.entity';

export interface JwtPayload {
  sub: string;
  phoneHash: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectRepository(User) private userRepository: Repository<User>,
    @InjectRepository(UserSession) private sessionRepository: Repository<UserSession>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') || 'medi-jwt-secret-change-in-production',
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: JwtPayload) {
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    const token = typeof authHeader === 'string' ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
    if (!token) {
      throw new UnauthorizedException('Missing access token');
    }

    const activeSession = await this.sessionRepository.findOne({
      where: { token, expiresAt: MoreThan(new Date()) },
    });
    if (!activeSession) {
      throw new UnauthorizedException('Session expired or logged out. Please login again.');
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
      relations: ['roles'],
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or not found');
    }

    return {
      id: user.id,
      phoneHash: user.phoneHash,
      roles: user.roles?.map((r) => r.name) ?? [],
    };
  }
}
