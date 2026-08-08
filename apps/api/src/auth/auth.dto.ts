import { z } from 'zod';

export const loginSchema = z.object({
  tenantCode: z.string().trim().min(1).max(64),
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(128),
});

export type LoginDto = z.infer<typeof loginSchema>;
