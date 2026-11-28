import { Component } from '@angular/core';
import { ThemeService } from '../theme.service';

@Component({
  selector: 'app-nav-menu',
  templateUrl: './nav-menu.component.html',
  styleUrls: ['./nav-menu.component.css']
})
export class NavMenuComponent {
  readonly pages = [
    { path: '/status', label: 'Status', icon: '\uf21e' },
    { path: '/openhd', label: 'OpenHD', icon: '\uf085' },
    { path: '/logs', label: 'Logs', icon: '\uf03a' },
    { path: '/terminal', label: 'Terminal', icon: '\uf120' },
    { path: '/connect', label: 'Connect', icon: '\uf6ff' }
  ];
  constructor(public themeService: ThemeService) {}
}
