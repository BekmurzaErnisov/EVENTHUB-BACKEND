import { ConfigService } from '@nestjs/config';

function getRequiredSecret(configService: ConfigService, name: string): string {
  const secret = configService.get<string>(name)?.trim();
  if (!secret) {
    throw new Error(`${name} не задан. Добавьте его в .env`);
  }
  return secret;
}

// Секрет для access-токена (живёт 15 минут, отправляется с каждым запросом)
export function getJwtSecret(configService: ConfigService): string {
  return getRequiredSecret(configService, 'JWT_SECRET');
}

// Отдельный секрет для refresh-токена (живёт 7 дней, нужен только для /auth/refresh).
// Если секрет один, refresh-токен проходит проверку как обычный access-токен,
// и украденный refresh-токен даёт доступ к API на целую неделю.
export function getJwtRefreshSecret(configService: ConfigService): string {
  return getRequiredSecret(configService, 'JWT_REFRESH_SECRET');
}
