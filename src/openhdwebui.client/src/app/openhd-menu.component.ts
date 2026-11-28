import { Component } from '@angular/core';

@Component({
  selector: 'app-openhd-menu',
  template: `
    <nav class="section-tabs" aria-label="OpenHD sections">
      <a *ngFor="let tab of tabs" [routerLink]="tab.label.toLowerCase()" [attr.aria-label]="tab.label" [title]="tab.label" routerLinkActive="selected"
         ariaCurrentWhenActive="page"><span class="glyph" aria-hidden="true">{{tab.icon}}</span><span class="tab-label">{{tab.label}}</span></a>
    </nav>
    <router-outlet></router-outlet>
  `
})
export class OpenHdMenuComponent {
  readonly tabs = [
    { label: 'Link', icon: '\uf1eb' }, { label: 'Camera', icon: '\uf030' },
    { label: 'Storage', icon: '\uf51f' }, { label: 'Air', icon: '\uf1d8' },
    { label: 'Ground', icon: '\uf519' }
  ];
}
