import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { RegistrationsService } from './registrations.service';
import { Registration } from './entities/registration.entity';

// @nestjs/typeorm v12 — ESM-only пакет, Jest (CommonJS) не может его загрузить.
// В unit-тесте нам от него нужен только декоратор @InjectRepository,
// поэтому подменяем его пустым декоратором.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

// Unit-тесты без настоящей базы: подменяем DataSource и EntityManager
// простыми объектами (mock), которые возвращают нужные нам данные.

const tomorrow = () => new Date(Date.now() + 24 * 60 * 60 * 1000);
const yesterday = () => new Date(Date.now() - 24 * 60 * 60 * 1000);

function createService(options: {
  event: { id: string; date: Date; capacity: number } | null;
  existingRegistration?: object | null;
  registrationsCount?: number;
}) {
  const manager = {
    createQueryBuilder: jest.fn().mockReturnValue({
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(options.event),
    }),
    findOne: jest.fn().mockResolvedValue(options.existingRegistration ?? null),
    count: jest.fn().mockResolvedValue(options.registrationsCount ?? 0),
    create: jest.fn((_entity: unknown, data: object) => data),
    save: jest.fn((data: object) => Promise.resolve({ id: 'reg-1', ...data })),
  };

  // dataSource.transaction(callback) просто вызывает callback с нашим manager
  const dataSource = {
    transaction: jest.fn((callback: (m: typeof manager) => unknown) =>
      callback(manager),
    ),
  } as unknown as DataSource;

  const repository = {} as Repository<Registration>;
  const service = new RegistrationsService(repository, dataSource);

  return { service, manager };
}

describe('RegistrationsService.register', () => {
  it('записывает пользователя, если места есть', async () => {
    const { service, manager } = createService({
      event: { id: 'event-1', date: tomorrow(), capacity: 10 },
      registrationsCount: 3,
    });

    const result = await service.register('event-1', 'user-1');

    expect(result).toMatchObject({ eventId: 'event-1', userId: 'user-1' });
    expect(manager.save).toHaveBeenCalledTimes(1);
  });

  it('бросает 404, если мероприятия нет', async () => {
    const { service } = createService({ event: null });

    await expect(service.register('missing', 'user-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('не даёт записаться на прошедшее мероприятие', async () => {
    const { service } = createService({
      event: { id: 'event-1', date: yesterday(), capacity: 10 },
    });

    await expect(service.register('event-1', 'user-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('не даёт записаться дважды', async () => {
    const { service } = createService({
      event: { id: 'event-1', date: tomorrow(), capacity: 10 },
      existingRegistration: { id: 'reg-old' },
    });

    await expect(service.register('event-1', 'user-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('не даёт записаться, когда места закончились', async () => {
    const { service, manager } = createService({
      event: { id: 'event-1', date: tomorrow(), capacity: 5 },
      registrationsCount: 5,
    });

    await expect(service.register('event-1', 'user-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(manager.save).not.toHaveBeenCalled();
  });
});
