import type { TransformFnParams } from 'class-transformer';

// Общие функции для @Transform в DTO.
// Раньше одна и та же стрелочная функция была скопирована в три DTO.

// " User@Mail.COM " -> "user@mail.com", чтобы один email не регистрировался дважды
export function normalizeEmail({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

// Пустая строка из формы считается "поле не передали"
export function emptyToUndefined({ value }: TransformFnParams): unknown {
  return value === '' ? undefined : value;
}
