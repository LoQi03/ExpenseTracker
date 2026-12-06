import { z } from 'zod';

export const householdRoles = ['owner', 'member'] as const;
export type HouseholdRole = (typeof householdRoles)[number];

export const householdNameSchema = z
  .string()
  .trim()
  .min(1, 'A név kötelező.')
  .max(60, 'A név legfeljebb 60 karakter.');

export const createHouseholdSchema = z.object({ name: householdNameSchema });
export type CreateHouseholdRequest = z.input<typeof createHouseholdSchema>;

export const updateHouseholdSchema = z.object({ name: householdNameSchema });
export type UpdateHouseholdRequest = z.input<typeof updateHouseholdSchema>;

export const updateMemberSchema = z.object({ role: z.enum(householdRoles) });
export type UpdateMemberRequest = z.input<typeof updateMemberSchema>;

export interface HouseholdMemberDto {
  userId: string;
  name: string;
  initials: string;
  role: HouseholdRole;
  /** Kilépett vagy eltávolított tag: a korábbi tételei miatt a neve megmarad. */
  active: boolean;
}

export interface HouseholdDto {
  id: string;
  name: string;
  /** Az aktuális felhasználó szerepe. */
  myRole: HouseholdRole;
  members: HouseholdMemberDto[];
  createdAt: string;
}

export interface InviteDto {
  id: string;
  /** Csak létrehozáskor jön vissza (AD-5: az adatbázisban csak a hash van). */
  url?: string;
  expiresAt: string;
  createdAt: string;
}

export interface InvitePreviewDto {
  householdName: string;
  memberCount: number;
  valid: boolean;
  /** Ha érvénytelen: miért (lejárt, visszavont, nem létezik). */
  reason?: string;
  alreadyMember?: boolean;
}
