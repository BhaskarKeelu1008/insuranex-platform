import { Inject, Injectable } from '@nestjs/common';
import { permissions, type Database } from '@insuranex/database';

import { DATABASE } from '../database/database.tokens';

@Injectable()
export class PermissionsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list() {
    const items = await this.db
      .select({
        id: permissions.id,
        resource: permissions.resource,
        action: permissions.action,
        description: permissions.description,
        metadata: permissions.metadata,
      })
      .from(permissions);
    return { items };
  }
}
