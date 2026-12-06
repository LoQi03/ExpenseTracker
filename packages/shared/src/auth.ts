import { z } from 'zod';
import type { UserDto } from './users.js';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Az e-mail cím kötelező.'),
  password: z.string().min(1, 'A jelszó kötelező.'),
});
export type LoginRequest = z.input<typeof loginSchema>;

export interface AuthResponse {
  accessToken: string;
  /** Az access token lejárata másodpercben. */
  expiresIn: number;
  user: UserDto;
}
