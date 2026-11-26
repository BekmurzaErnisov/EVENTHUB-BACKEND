import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getJwtRefreshSecret, getJwtSecret } from '../../config/jwt.config';

export interface JwtPayload {
  sub: string;
  email?: string;
}

// Выпуск и проверка JWT в одном месте.
// Раньше одинаковый код генерации токенов был и в AuthService, и в UsersService.
@Injectable()
export class TokensService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async generateTokens(userId: string, email: string) {
    const payload: JwtPayload = { sub: userId, email };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: getJwtSecret(this.configService),
        expiresIn: '15m',
      }),
      this.jwtService.signAsync(payload, {
        secret: getJwtRefreshSecret(this.configService),
        expiresIn: '7d',
      }),
    ]);

    return { access_token: accessToken, refresh_token: refreshToken };
  }

  // Проверяем refresh-токен ЕГО секретом: access-токен здесь не пройдёт, и наоборот
  verifyRefreshToken(refreshToken: string): Promise<JwtPayload> {
    return this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
      secret: getJwtRefreshSecret(this.configService),
    });
  }
}
