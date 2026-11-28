import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  isDark = true;

  constructor() {
    try { this.isDark = localStorage.getItem('openhd-theme') !== 'light'; } catch {}
    document.body.classList.toggle('dark-theme', this.isDark);
  }

  toggle(): void {
    this.isDark = !this.isDark;
    document.body.classList.toggle('dark-theme', this.isDark);
    try { localStorage.setItem('openhd-theme', this.isDark ? 'dark' : 'light'); } catch {}
  }
}
