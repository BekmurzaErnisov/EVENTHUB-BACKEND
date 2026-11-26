import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { TokensService } from '../tokens/tokens.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly tokensService: TokensService,
  ) {}

  // Выпускаем новую пару токенов и запоминаем refresh-токен (в виде хэша).
  // Старый refresh-токен после этого перестаёт работать.
  private async issueTokens(userId: string, email: string) {
    const tokens = await this.tokensService.generateTokens(userId, email);
    await this.usersService.updateRefreshToken(userId, tokens.refresh_token);
    return tokens;
  }

  async validateUser(email: string, pass: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Неверный email или пароль');
    }

    const isPasswordValid = await bcrypt.compare(pass, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Неверный email или пароль');
    }

    // Убираем хэши из ответа: клиенту их видеть нельзя
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, refreshTokenHash, ...result } = user;
    return result;
  }

  async login(loginDto: LoginDto) {
    const user = await this.validateUser(loginDto.email, loginDto.password);
    const tokens = await this.issueTokens(user.id, user.email);

    return {
      ...tokens,
      user,
    };
  }

  async refreshTokens(refreshToken: string) {
    let userId: string;
    try {
      const payload = await this.tokensService.verifyRefreshToken(refreshToken);
      userId = payload.sub;
    } catch {
      // Подпись не сошлась или токен истёк
      throw new UnauthorizedException('Невалидный refresh token');
    }

    const user = await this.usersService.findById(userId);
    if (!user || !this.usersService.isRefreshTokenValid(user, refreshToken)) {
      throw new ForbiddenException('Доступ запрещен');
    }

    return this.issueTokens(user.id, user.email);
  }

  async logout(userId: string) {
    await this.usersService.updateRefreshToken(userId, null);
    return { message: 'Вы вышли из аккаунта' };
  }
}
