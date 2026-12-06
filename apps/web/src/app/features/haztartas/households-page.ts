import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Váz: a megfelelő epic tölti ki. */
@Component({
  selector: 'app-households-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>Hamarosan.</p>',
})
export class HouseholdsPage {}
