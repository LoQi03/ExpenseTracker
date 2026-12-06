import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate, type VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { ToastService } from '../../shared/ui/toast.service';

/** A Chrome/Android `beforeinstallprompt` eseménye (nem szabványos, ezért saját típus). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * AD-9: online-first PWA. Új verziónál jelez és egy gombbal frissít; figyeli a hálózatot;
 * Androidon felajánlja a telepítést, iOS-en megmutatja, hogyan tehető a kezdőképernyőre.
 */
@Injectable({ providedIn: 'root' })
export class PwaService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly toast = inject(ToastService);
  private installEvent: BeforeInstallPromptEvent | null = null;

  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly canInstall = signal(false);
  readonly isStandalone = signal(
    typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true),
  );
  readonly isIos = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  constructor() {
    const destroyRef = inject(DestroyRef);
    const setOnline = () => this.online.set(navigator.onLine);
    window.addEventListener('online', setOnline);
    window.addEventListener('offline', setOnline);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      this.installEvent = e as BeforeInstallPromptEvent;
      this.canInstall.set(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const onInstalled = () => {
      this.canInstall.set(false);
      this.isStandalone.set(true);
    };
    window.addEventListener('appinstalled', onInstalled);
    destroyRef.onDestroy(() => {
      window.removeEventListener('online', setOnline);
      window.removeEventListener('offline', setOnline);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    });

    // iOS telepített app: az első elrendezésnél a rögzített alsó menü rossz helyre kerülhet, amíg nem
    // görget az ember (lásd .app-page a styles.css-ben). Egy láthatatlan 1 px-es görgetés újraszámoltatja.
    if (this.isIos && this.isStandalone()) {
      const nudge = () =>
        setTimeout(() => {
          if (window.scrollY === 0) {
            window.scrollTo(0, 1);
            requestAnimationFrame(() => window.scrollTo(0, 0));
          }
        }, 300);
      window.addEventListener('load', nudge, { once: true });
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && nudge());
    }

    if (this.swUpdate.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(
          filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe(() =>
          this.toast.show('Új verzió érhető el.', 'info', {
            sticky: true,
            action: { label: 'Frissítés', run: () => this.activateUpdate() },
          }),
        );
      this.swUpdate.unrecoverable.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => location.reload());
    }
  }

  async install(): Promise<void> {
    if (!this.installEvent) return;
    await this.installEvent.prompt();
    await this.installEvent.userChoice;
    this.installEvent = null;
    this.canInstall.set(false);
  }

  private async activateUpdate(): Promise<void> {
    await this.swUpdate.activateUpdate();
    location.reload();
  }
}
