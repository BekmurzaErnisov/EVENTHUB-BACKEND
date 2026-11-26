import { Transform } from 'class-transformer';
import { normalizeEmail } from '../../../common/transforms';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString({ message: 'Имя должно быть строкой' })
  @IsNotEmpty({ message: 'Имя не должно быть пустым' })
  name: string;

  @IsOptional()
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Некорректный формат email' })
  email: string;
}
