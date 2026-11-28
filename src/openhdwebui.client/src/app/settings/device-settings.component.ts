import { ActivatedRoute, Router } from '@angular/router';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';

interface DeviceSetting {
  id: string; label: string; description?: string; group?: string;
  type: 'int32' | 'string'; value: number | string;
  readOnly?: boolean; writable?: boolean; requiresReboot?: boolean; reason?: string;
  minimum?: number; maximum?: number;
  choices?: { label: string; value: number | string }[];
}

@Component({
  selector: 'app-device-settings',
  templateUrl: './device-settings.component.html',
  styleUrls: ['./device-settings.component.css']
})
export class DeviceSettingsComponent implements OnInit, OnDestroy {
  readonly title: string;
  readonly camera: boolean;
  target = '101/191'; settings: DeviceSetting[] = []; busy = false; message = '';
  query = '';
  groups: string[] = [];
  selectedGroup = '';
  groupName(s: DeviceSetting): string { return s.group?.trim() || 'General'; }
  get visibleSettings(): DeviceSetting[] {
    const term = this.query.trim().toLowerCase();
    return term ? this.settings.filter(s =>
      [s.label, s.id, s.group].some(value => value?.toLowerCase().includes(term))) :
      this.settings.filter(s => this.groupName(s) === this.selectedGroup);
  }
  private pending?: Subscription;
  constructor(private readonly http: HttpClient, route: ActivatedRoute, private router: Router) {
    this.title = route.snapshot.data['title'] ?? '';
    this.camera = this.title === 'Camera';
    this.target = route.snapshot.data['target'] ?? '101/191';
  }
  ngOnInit(): void {
    if (!this.title) {
      const open = (tab: string) => this.router.navigate(['/openhd', tab], {replaceUrl: true});
      this.pending = this.http.get<{mode: string}>('/api/air-ground').subscribe({
        next: unit => open(unit.mode === 'ground' ? 'ground' : unit.mode === 'record' ? 'camera' : 'air'),
        error: () => open('air')
      });
      return;
    }
    this.refresh();
  }
  ngOnDestroy(): void { this.pending?.unsubscribe(); }
  refresh(): void {
    this.pending?.unsubscribe();
    const target = this.target;
    this.settings = []; this.message = ''; this.busy = true;
    this.pending = this.http.get<{version: number; settings: DeviceSetting[]}>(`/api/device-settings/${target}`).subscribe({
      next: result => {
        this.busy = false;
        this.settings = result.settings;
        this.groups = Array.from(new Set(this.settings.map(s => this.groupName(s))));
        if (!this.groups.includes(this.selectedGroup)) this.selectedGroup = this.groups[0] ?? '';
        this.message = '';
      },
      error: error => {
        this.busy = false;
        this.message = error.error?.message || 'Device settings unavailable';
      }
    });
  }
  save(s: DeviceSetting): void {
    const target = this.target;
    this.busy = true;
    const value = s.type === 'int32' ? Number(s.value) : String(s.value);
    this.pending = this.http.put(`/api/device-settings/${target}/${encodeURIComponent(s.id)}`, {value}).subscribe({
      next: () => { this.busy = false; if (target === this.target) this.refresh(); },
      error: e => { this.busy = false; this.message = e.error?.message || 'Setting was not accepted'; }
    });
  }
}
