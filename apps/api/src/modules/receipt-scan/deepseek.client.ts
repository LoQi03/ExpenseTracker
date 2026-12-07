import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';

/** A DeepSeek hívás hibája; az üzenet soha nem tartalmazza a kulcsot vagy a képet (INV-6). */
export class DeepSeekError extends Error {
  constructor(readonly status: number | null) {
    super(status === null ? 'DeepSeek: hálózati hiba' : `DeepSeek: HTTP ${status}`);
    this.name = 'DeepSeekError';
  }
}

export interface ReceiptImage {
  buffer: Buffer;
  /** A bájtokból felismert típus (image/jpeg, image/png, image/webp). */
  mimeType: string;
}

export const RECEIPT_PROMPT = `Magyar bolti blokk (nyugta) fényképét kapod. Olvasd ki, és CSAK egy JSON objektumot adj vissza, magyarázat és markdown nélkül, pontosan ebben a formában:
{"store": "bolt neve", "date": "YYYY-MM-DD", "totalHuf": 12345, "items": [{"name": "tétel neve", "quantity": 1, "totalHuf": 499, "discountHuf": 100}], "discounts": [{"name": "kedvezmény neve", "amountHuf": 300}]}
Szabályok:
- Minden összeg egész forint (HUF), szám típusú, ezres elválasztó nélkül.
- items[].totalHuf a sor EREDETI végösszege (mennyiség × egységár) a kedvezmény levonása ELŐTT, nem az egységár.
- quantity a darabszám vagy a súly (pl. 0.642 kg esetén 0.642); ha nem látszik, 1.
- KEDVEZMÉNYEK – figyelj rájuk alaposan! Ilyen sorok például: "KEDVEZMÉNY", "KEDV.", "AKCIÓ", "AKCIÓS ÁR", "ENGEDMÉNY", "KUPON", "Lidl Plus", "Tesco Clubcard", "SPAR plus", "MATRICA", "-20%", "2+1", vagy bármilyen negatív (mínuszos) összeg.
  - Ha a kedvezmény egy tételhez tartozik (jellemzően közvetlenül alatta áll, vagy megnevezi a terméket), NE vond le te magad: írd a tétel "discountHuf" mezőjébe pozitív számként (pl. -150 → 150). Ha egy tételhez több kedvezmény tartozik, add össze őket.
  - Ha a kedvezmény az egész vásárlásra vonatkozik (pl. kupon a végén, "összes kedvezmény" helyett egyedi blokkszintű engedmény), tedd a "discounts" listába pozitív amountHuf-fal.
  - Ha a blokk alján csak egy "Megtakarítás" / "Összes kedvezmény" összesítő sor van, és a kedvezmények már a tételek alatt is szerepelnek, azt NE vedd fel még egyszer.
  - A kedvezmény soha nem külön tétel, és tételnek nincs negatív összege.
- Ne vedd fel tételnek: részösszeg, ÁFA összesítő, fizetési mód, visszajáró, betétdíj-visszaváltás összesítője.
- A tételnevet a blokk szerint írd, a rövidítéseket csak óvatosan bontsd ki (pl. "TEJ 2,8% 1L"), ne találgass.
- date: a vásárlás dátuma YYYY-MM-DD formában, ha nem olvasható: null.
- totalHuf: a blokk végösszege ("ÖSSZESEN" / "FIZETENDŐ"), a kedvezmények UTÁN, ha nem olvasható: null.
- store: a bolt / üzlet neve, ha nem olvasható: "".
- Ha a kép nem blokk, adj vissza: {"store": "", "date": null, "totalHuf": null, "items": [], "discounts": []}`;

/**
 * AD-7: OpenAI-kompatibilis Chat Completions hívás a DeepSeek felé (globális fetch).
 * Csak a modell nyers szöveges válaszát adja vissza; a feldolgozás a service dolga.
 * Az e2e tesztek ezt a providert cserélik hamisra.
 */
@Injectable()
export class DeepSeekClient {
  constructor(@Inject(ENV) private readonly env: Env) {}

  async readReceipt(image: ReceiptImage, signal: AbortSignal): Promise<string> {
    const base = this.env.DEEPSEEK_BASE_URL.replace(/\/+$/, '');
    let res: Response;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.env.DEEPSEEK_API_KEY ?? ''}`,
        },
        body: JSON.stringify({
          model: this.env.DEEPSEEK_MODEL,
          temperature: 0,
          max_tokens: 8000,
          stream: false,
          messages: [
            { role: 'system', content: RECEIPT_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Olvasd ki ezt a blokkot, és add vissza a JSON-t.' },
                {
                  type: 'image_url',
                  image_url: { url: `data:${image.mimeType};base64,${image.buffer.toString('base64')}` },
                },
              ],
            },
          ],
        }),
      });
    } catch (e) {
      if (signal.aborted) throw e;
      throw new DeepSeekError(null);
    }
    if (!res.ok) {
      // A választ nem olvassuk be és nem naplózzuk: csak a státusz számít.
      await res.body?.cancel().catch(() => undefined);
      throw new DeepSeekError(res.status);
    }
    const data = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: unknown } }[];
    } | null;
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : '';
  }
}
