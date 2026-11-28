import { Component } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith, timer } from 'rxjs';
import { ThemeService } from './theme.service';

const headings: Record<string, [string, string]> = {
  status: ['System status', '\uf21e'], openhd: ['OpenHD', '\uf085'],
  connect: ['Connect', '\uf6ff'], hardware: ['Hardware', '\uf2db'],
  logs: ['Logs', '\uf03a'], terminal: ['Terminal', '\uf120'], update: ['Updates', '\uf019']
};

@Component({ selector: 'app-root', templateUrl: './app.component.html' })
export class AppComponent {
  readonly clock = timer(0, 15000).pipe(map(() => new Date()));
  readonly heading = this.router.events.pipe(
    filter(event => event instanceof NavigationEnd), startWith(null),
    map(() => headings[this.router.url.split(/[/?#]/)[1]] ?? headings['status'])
  );
  constructor(private router: Router, public theme: ThemeService) {}
  reload(): void { window.location.reload(); }
}
