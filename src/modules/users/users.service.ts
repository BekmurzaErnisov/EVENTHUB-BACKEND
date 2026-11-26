import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { createHash } from 'crypto';
import { TokensService } from '../tokens/tokens.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly tokensService: TokensService,
  ) {}

  async register(dto: CreateUserDto) {
    const existingUser = await this.userRepository.findOne({
      where: { email: dto.email },
    });
    if (existingUser) {
      throw new ConflictException('Пользователь с таким email уже существует');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = this.userRepository.create({
      email: dto.email,
      passwordHash: passwordHash,
      name: dto.name,
    });

    const savedUser = await this.userRepository.save(user);

    const tokens = await this.tokensService.generateTokens(
      savedUser.id,
      savedUser.email,
    );
    await this.updateRefreshToken(savedUser.id, tokens.refresh_token);

    return {
      ...tokens,
      user: {
        id: savedUser.id,
        email: savedUser.email,
        name: savedUser.name,
      },
    };
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('LOWER(user.email) = :email', { email: email.toLowerCase() })
      .getOne();
  }

  async getProfile(userId: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    return this.toPublicUser(user);
  }

  async updateProfile(userId: string, dto: UpdateUserDto) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    const patch: Partial<User> = {};

    if (dto.email && dto.email !== user.email) {
      const existingUser = await this.userRepository.findOne({
        where: { email: dto.email },
      });

      if (existingUser) {
        throw new ConflictException('Этот email уже используется');
      }

      patch.email = dto.email;
    }

    if (dto.name) {
      patch.name = dto.name;
    }

    if (Object.keys(patch).length > 0) {
      await this.userRepository.update(userId, patch);
    }

    return this.getProfile(userId);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    const isOldPasswordValid = await bcrypt.compare(
      dto.oldPassword,
      user.passwordHash,
    );

    if (!isOldPasswordValid) {
      throw new BadRequestException('Неверный старый пароль');
    }

    await this.userRepository.update(userId, {
      passwordHash: await bcrypt.hash(dto.newPassword, 10),
      refreshTokenHash: null,
    });

    return { message: 'Пароль успешно изменен' };
  }

  // Для refresh-токена используем SHA-256, а не bcrypt.
  // bcrypt учитывает только первые 72 байта строки, а у JWT они одинаковые
  // для всех токенов одного пользователя (заголовок + id). Из-за этого
  // любой старый refresh-токен проходил проверку, и logout его не отзывал.
  // Пароли по-прежнему хэшируем bcrypt — там это правильный выбор.
  private hashRefreshToken(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }

  async updateRefreshToken(
    userId: string,
    refreshToken: string | null,
  ): Promise<void> {
    const hash = refreshToken ? this.hashRefreshToken(refreshToken) : null;
    await this.userRepository.update(userId, { refreshTokenHash: hash });
  }

  isRefreshTokenValid(
    user: { refreshTokenHash?: string | null },
    refreshToken: string,
  ): boolean {
    if (!user.refreshTokenHash) return false;
    return user.refreshTokenHash === this.hashRefreshToken(refreshToken);
  }

  async findById(id: string) {
    return this.userRepository.findOne({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        refreshTokenHash: true,
      },
    });
  }

  async removeAccount(userId: string) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    await this.userRepository.softRemove(user);

    return { message: 'Аккаунт успешно удален' };
  }

  async updateAvatar(userId: string, file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Файл аватара не передан');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    const avatarUrl = `/uploads/${file.filename}`;
    await this.userRepository.update(userId, { avatarUrl });

    return { avatarUrl };
  }

  async deleteAvatar(userId: string) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Пользователь не найден');

    await this.userRepository.update(userId, { avatarUrl: null });
    return this.getProfile(userId);
  }

  private toPublicUser(user: User) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl,
    };
  }
}
