import { describe, expect, it, vi } from 'vitest';

import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  const controller = new HealthController(new HealthService());

  it('returns ok for /health', () => {
    expect(controller.getHealth()).toEqual({ status: 'ok' });
  });

  it('returns ok for /health/live', () => {
    expect(controller.getLiveness()).toEqual({ status: 'ok' });
  });

  it('returns readiness payload for /health/ready and sets 503 when degraded', async () => {
    const res = { status: vi.fn() } as unknown as import('express').Response;
    const result = await controller.getReadiness(res);
    expect(result.status).toMatch(/ok|degraded/);
    expect(result.checks).toHaveProperty('database');
    expect(result.checks).toHaveProperty('redis');
    if (result.status !== 'ok') {
      expect(res.status).toHaveBeenCalledWith(503);
    }
  });
});
