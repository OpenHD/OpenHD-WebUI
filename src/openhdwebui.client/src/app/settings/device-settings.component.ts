import { Component, Input, OnChanges, OnInit, OnDestroy } from '@angular/core';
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
  template: `<section class="card">
    <h3>Connected OpenHD settings</h3>
    <select [(ngModel)]="target" (ngModelChange)="refresh()" [disabled]="busy">
      <option value="101/191">Air</option><option value="100/191">Ground</option>
      <option value="101/100">Camera 1</option><option value="101/101">Camera 2</option>
    </select>
    <button (click)="refresh()" [disabled]="busy">Refresh</button>
    <p *ngIf="message" role="status">{{message}}</p>
    <div *ngFor="let s of settings" class="device-setting">
      <label>{{s.label || s.id}} <small>{{s.id}}</small></label>
      <p>{{s.description}}</p>
      <p *ngIf="s.reason">{{s.reason}}</p>
      <select *ngIf="s.choices?.length" [(ngModel)]="s.value" [disabled]="busy || s.readOnly || s.writable === false">
        <option *ngFor="let c of s.choices" [ngValue]="c.value">{{c.label}}</option>
      </select>
      <input *ngIf="!s.choices?.length" [(ngModel)]="s.value" [type]="s.type === 'int32' ? 'number' : 'text'"
        [min]="s.minimum ?? null" [max]="s.maximum ?? null" [disabled]="busy || s.readOnly || s.writable === false">
      <button *ngIf="!s.readOnly && s.writable !== false" [disabled]="busy" (click)="save(s)">Apply</button>
      <small *ngIf="s.requiresReboot">Reboot required after applying</small>
    </div>
  </section>`,
  styles: [`.device-setting {padding: 12px 0; border-bottom: 1px solid #8884} small {opacity: .7} p {margin: 6px 0}`]
})
export class DeviceSettingsComponent implements OnChanges, OnInit, OnDestroy {
  @Input() role?: string;
  target = '101/191'; settings: DeviceSetting[] = []; busy = false; message = '';
  private generation = 0;
  private pending?: Subscription;
  constructor(private readonly http: HttpClient) {}
  ngOnInit(): void { this.refresh(); }
  ngOnChanges(): void {
    this.target = this.role === 'ground' ? '100/191' : this.role === 'record' ? '101/100' : '101/191';
    this.refresh();
  }
  ngOnDestroy(): void { this.pending?.unsubscribe(); }
  clear(): void { this.generation++; this.settings = []; this.message = ''; }
  refresh(): void {
    this.pending?.unsubscribe();
    const target = this.target, generation = ++this.generation;
    this.settings = []; this.busy = true;
    this.pending = this.http.get<{version: number; settings: DeviceSetting[]}>(`/api/device-settings/${target}`).subscribe({
      next: r => { this.busy = false; if (generation === this.generation) { this.settings = r.settings; this.message = ''; } },
      error: e => { this.busy = false; if (generation === this.generation) this.message = e.error?.message || 'Device settings unavailable'; }
    });
  }
  save(s: DeviceSetting): void {
    const target = this.target;
    this.busy = true;
    const value = s.type === 'int32' ? Number(s.value) : String(s.value);
    this.http.put(`/api/device-settings/${target}/${encodeURIComponent(s.id)}`, {value}).subscribe({
      next: () => { this.busy = false; if (target === this.target) this.refresh(); },
      error: e => { this.busy = false; this.message = e.error?.message || 'Setting was not accepted'; }
    });
  }
}
