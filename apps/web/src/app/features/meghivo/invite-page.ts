import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Váz: a megfelelő epic tölti ki. */
@Component({
  selector: 'app-invite-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>Hamarosan.</p>',
})
export class InvitePage {}
