import { HttpStatus } from '@nestjs/common';
import { Types } from 'mongoose';
import { ProblemException } from './problem.js';

/** Felhasználói bevitel szó szerinti kereséséhez (regex speciális karakterek nélkül). */
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function toObjectId(id: string, notFoundTitle = 'Nem található'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) throw new ProblemException(HttpStatus.NOT_FOUND, notFoundTitle);
  return new Types.ObjectId(id);
}

const accentClasses: Record<string, string> = {
  a: '[aáàâä]',
  e: '[eéèêë]',
  i: '[iíìîï]',
  o: '[oóòôöő]',
  u: '[uúùûüű]',
};

/**
 * Laza (fuzzy) kereséshez: a keresőszöveget szavakra bontja, és szavanként ékezetfüggetlen,
 * kis-nagybetűt nem figyelő mintát ad. Minden szónak illeszkednie kell valamelyik mezőre.
 */
export function fuzzyTerms(query: string): RegExp[] {
  return query
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((word) => {
      const pattern = word.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split('')
        .map((ch) => accentClasses[ch] ?? escapeRegex(ch))
        .join('');
      return new RegExp(pattern, 'i');
    });
}
