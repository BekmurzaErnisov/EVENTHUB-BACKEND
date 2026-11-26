import { Module } from '@nestjs/common';
import { TokensService } from './tokens.service';

// Отдельный модуль, чтобы TokensService могли использовать и UsersModule (регистрация),
// и AuthModule (логин, refresh) без циклической зависимости между ними.
@Module({
  providers: [TokensService],
  exports: [TokensService],
})
export class TokensModule {}
