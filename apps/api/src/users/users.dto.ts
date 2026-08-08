import { z } from 'zod';

export const createUserSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(128),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  status: z.enum(['ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE']).optional(),
  roleIds: z.array(z.string().uuid()).optional(),
});

export const updateUserSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().max(320).optional(),
  status: z.enum(['ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE']).optional(),
  roleIds: z.array(z.string().uuid()).optional(),
  password: z.string().min(8).max(128).optional(),
});

export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
