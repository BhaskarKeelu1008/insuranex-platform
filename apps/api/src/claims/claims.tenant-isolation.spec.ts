import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('Phase 14 claim tenant isolation predicates', () => {
  it('claim mutation updates include tenantId in WHERE clauses', () => {
    const file = path.resolve(__dirname, 'claims.service.ts');
    const src = readFileSync(file, 'utf8');

    // Dangerous patterns: update(claims).set(...).where(eq(claims.id, ...)) without tenantId nearby
    const updateBlocks = src.split('.update(claims)');
    for (let i = 1; i < updateBlocks.length; i += 1) {
      const block = updateBlocks[i]!.slice(0, 500);
      const whereIdx = block.indexOf('.where(');
      expect(whereIdx).toBeGreaterThan(-1);
      const whereExpr = block.slice(whereIdx, whereIdx + 280);
      expect(whereExpr).toMatch(/tenantId/);
    }
  });
});
