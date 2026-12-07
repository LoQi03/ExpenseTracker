import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import type { ReceiptScanJobDto, ReceiptScanResult } from '@expensetracker/shared';
import { filter, map, switchMap, take, timeout, timer, type Subscription } from 'rxjs';
import { errorMessage } from '../../core/http/problem';
import { Icon } from '../ui/icon';
import { ToastService } from '../ui/toast.service';
import { downscaleImage } from './downscale-image';

const MANUAL_HINT = 'A tételeket kézzel is rögzítheted.';
/** Lekérdezési gyakoriság és a teljes várakozás felső határa (a szerver 10 perc után maga is feladja). */
const POLL_MS = 2000;
const MAX_WAIT_MS = 12 * 60 * 1000;

/**
 * Story 5.2: „Blokk fotó” gomb. Kamera / galéria → kicsinyítés → POST /api/v1/receipt-scans →
 * a javaslat a `scanned` eseményen megy ki; menteni a felhasználó ment (INV-5).
 */
@Component({
  selector: 'app-receipt-capture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="flex flex-col items-center gap-1">
      @if (busy()) {
        <div
          class="flex w-full items-center justify-between gap-3 rounded-box border border-base-300 px-4 py-3"
          role="status"
          aria-live="polite"
        >
          <span class="flex items-center gap-2">
            <span class="loading loading-spinner loading-md"></span>
            <span class="flex flex-col">
              <span>Blokk olvasása…</span>
              <span class="text-xs opacity-70">Hosszabb blokknál ez több percig is tarthat, ne zárd be az appot.</span>
            </span>
          </span>
          <button type="button" class="btn btn-ghost btn-sm" (click)="cancel()">Mégse</button>
        </div>
      } @else {
        <button type="button" class="btn btn-outline btn-lg w-full" [disabled]="disabled()" (click)="camera.click()">
          <app-icon name="camera" />
          Blokk fotó
        </button>
        <button
          type="button"
          class="btn btn-link btn-sm no-underline hover:underline"
          [disabled]="disabled()"
          (click)="gallery.click()"
        >
          Választás a galériából
        </button>
      }
      <input #camera type="file" accept="image/*" capture="environment" class="hidden" (change)="onSelected($event)" />
      <input #gallery type="file" accept="image/*" class="hidden" (change)="onSelected($event)" />
    </div>
  `,
})
export class ReceiptCapture {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  readonly disabled = input(false);
  readonly scanned = output<ReceiptScanResult>();

  protected readonly busy = signal(false);
  private request: Subscription | null = null;
  /** Minden új beolvasás / megszakítás növeli; a régi, még futó kicsinyítés eredménye így elvész. */
  private run = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
  }

  protected async onSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = ''; // ugyanaz a kép újra választható legyen
    if (!file || this.disabled()) return;

    this.cancel();
    const run = ++this.run;
    this.busy.set(true);
    let image: Blob;
    try {
      image = await downscaleImage(file);
    } catch (e) {
      if (run !== this.run) return;
      this.fail(e instanceof Error ? e.message : errorMessage(e));
      return;
    }
    if (run !== this.run) return;

    const body = new FormData();
    body.append('image', image, image.type === 'image/jpeg' ? 'blokk.jpg' : file.name || 'blokk');
    // Háttérben futó beolvasás: a feltöltés azonnal visszatér egy azonosítóval, utána 2 mp-enként
    // rövid kérésekkel kérdezzük le. Így a hosszú DeepSeek válaszidőt nem vágja el sem az iOS
    // (kb. 60 mp tétlenség után bontja a kérést), sem egy proxy.
    const headers = new HttpHeaders({ Prefer: 'respond-async' });
    this.request = this.http
      .post<ReceiptScanJobDto>('/api/v1/receipt-scans', body, { headers })
      .pipe(
        switchMap((job) =>
          timer(0, POLL_MS).pipe(
            switchMap(() => this.http.get<ReceiptScanJobDto>(`/api/v1/receipt-scans/jobs/${job.id}`)),
            filter((j) => j.status !== 'pending'),
            take(1),
            timeout(MAX_WAIT_MS),
          ),
        ),
        map((j) => {
          if (j.status === 'error' || !j.result) {
            throw new HttpErrorResponse({ status: j.error?.status ?? 500, error: { type: 'about:blank', ...j.error } });
          }
          return j.result;
        }),
      )
      .subscribe({
      next: (result) => {
        this.request = null;
        this.busy.set(false);
        if (result.items.length === 0 && result.totalHuf === null) {
          this.toast.show(`Nem találtam tételeket a képen. ${MANUAL_HINT}`, 'info');
        }
        this.scanned.emit(result);
      },
      error: (e: unknown) => {
        this.request = null;
        this.fail(errorMessage(e));
      },
    });
  }

  protected cancel(): void {
    this.run++;
    this.request?.unsubscribe();
    this.request = null;
    this.busy.set(false);
  }

  private fail(message: string): void {
    this.busy.set(false);
    this.toast.error(`${message} ${MANUAL_HINT}`);
  }
}
