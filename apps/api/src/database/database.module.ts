import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { createDb, createPool, type Database } from '@insuranex/database';

import { DATABASE, PG_POOL } from './database.tokens';

type PgPool = ReturnType<typeof createPool>;

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (): PgPool => {
        const url = process.env.DATABASE_URL;
        if (!url) {
          throw new Error('DATABASE_URL is required');
        }
        return createPool(url);
      },
    },
    {
      provide: DATABASE,
      inject: [PG_POOL],
      useFactory: (pool: PgPool): Database => createDb(pool),
    },
  ],
  exports: [DATABASE, PG_POOL],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(PG_POOL) private readonly pool: PgPool) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
