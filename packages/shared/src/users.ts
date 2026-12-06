import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'A jelszó legalább 8 karakter.')
  .max(128, 'A jelszó legfeljebb 128 karakter.');

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Érvénytelen e-mail cím.'));

export const nameSchema = z.string().trim().min(1, 'A név kötelező.').max(80, 'A név legfeljebb 80 karakter.');

/** INV-3: pénz egész forintban. */
export const hufSchema = z
  .number({ error: 'Összeg kötelező.' })
  .int('Egész forint legyen.')
  .min(0, 'Nem lehet negatív.')
  .max(1_000_000_000, 'Túl nagy összeg.');

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterRequest = z.input<typeof registerSchema>;

export const updateProfileSchema = z
  .object({
    name: nameSchema,
    /** A profilban megadott rendszeres havi jövedelem; null = nincs megadva. */
    monthlyIncomeHuf: hufSchema.nullable(),
  })
  .partial();
export type UpdateProfileRequest = z.input<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'A jelenlegi jelszó kötelező.'),
  newPassword: passwordSchema,
});
export type ChangePasswordRequest = z.input<typeof changePasswordSchema>;

export interface UserDto {
  id: string;
  name: string;
  email: string;
  /** A névből számolt monogram, pl. „NM”. */
  initials: string;
  monthlyIncomeHuf: number | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Monogram a névből: a vezetéknév és az utolsó név kezdőbetűje (magyar sorrendben „Nagy Máté” → „NM”).
 * Egyetlen szónál az első két betű.
 */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toLocaleUpperCase('hu');
  return (words[0]![0]! + words[words.length - 1]![0]!).toLocaleUpperCase('hu');
}
