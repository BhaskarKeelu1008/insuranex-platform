import 'reflect-metadata';

import { describe, expect, it } from 'vitest';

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

  it('returns readiness payload for /health/ready', async () => {
    const result = await controller.getReadiness();
    expect(result.status).toMatch(/ok|degraded/);
    expect(result.checks).toHaveProperty('database');
    expect(result.checks).toHaveProperty('redis');
  });
});
