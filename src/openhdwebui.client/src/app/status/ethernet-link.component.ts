import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, exhaustMap, of, Subscription, timer } from 'rxjs';

interface Port {
  name: string;
  state: string | null;
  speedMbps: number | null;
  duplex: string | null;
  txBytes: number | null;
  rxBytes: number | null;
}

@Component({
  selector: 'app-ethernet-link',
  template: `
    <section class="menu-panel ethernet">
      <header><h2><span class="glyph" aria-hidden="true">&#xf796;</span> Ethernet Link</h2>
        <span *ngIf="port?.state" class="port-state" [class.up]="port?.state === 'up'">{{port?.state === 'up' ? 'Active' : port?.state}}</span>
      </header>
      <p *ngIf="!port" role="status">{{message}}</p>
      <ng-container *ngIf="port as current">
        <label *ngIf="ports.length > 1">Interface
          <select [ngModel]="current.name" (ngModelChange)="selectPort($event)">
            <option *ngFor="let item of ports" [value]="item.name">{{item.name}}</option>
          </select>
        </label>
        <div class="speed">
          <span>Port speed · {{current.name}}</span>
          <strong>{{current.speedMbps == null ? 'N/A' : current.speedMbps + ' Mbit/s'}}</strong>
          <small>{{current.duplex === 'full' || current.duplex === 'half' ? current.duplex + ' duplex' : 'Duplex not reported'}}</small>
        </div>
        <div class="traffic">
          <h3>Throughput (Mbit/s)</h3>
          <p><span class="tx">TX {{latest ? (latest.tx | number:'1.1-1') : 'N/A'}}</span>
             <span class="rx">RX {{latest ? (latest.rx | number:'1.1-1') : 'N/A'}}</span></p>
          <svg *ngIf="samples.length > 1" viewBox="0 0 300 72" preserveAspectRatio="none" aria-label="Recent TX and RX throughput" role="img">
            <path d="M0 1H300 M0 36H300 M0 71H300" stroke="var(--select-border)" fill="none"/>
            <polyline [attr.points]="points('tx')" stroke="#00b9ef" />
            <polyline [attr.points]="points('rx')" stroke="#cc78ed" />
          </svg>
        </div>
      </ng-container>
      <a routerLink="/connect" class="menu-action">Network settings</a>
    </section>`,
  styles: [`
    :host { min-width: 0; }
    .ethernet { height: 100%; background: var(--hero-bg); padding: 18px; }
    header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    h2, h3 { font-weight: 700; font-size: 14px; margin: 0; }
    h2 { font-size: 18px; }
    h2 .glyph { color: #55aaff; }
    .port-state { text-transform: uppercase; color: var(--muted); }
    .up { color: var(--health-green, #11864d); }
    :host-context(.dark-theme) .up { color: #35dc72; }
    .speed, .traffic { margin-top: 12px; padding: 14px; background: var(--select-bg); border: 1px solid var(--select-border); border-radius: 10px; }
    .speed strong { display: block; font-size: 22px; }
    .speed small { color: var(--muted); }
    .traffic p { margin: 8px 0; display: flex; gap: 12px; }
    .tx, .rx { border-left: 3px solid #00b9ef; padding-left: 6px; }
    .rx { border-color: #cc78ed; }
    svg { width: 100%; height: 72px; }
    polyline { fill: none; stroke-width: 2; vector-effect: non-scaling-stroke; }
    a { display: inline-flex; align-items: center; text-decoration: none; margin-top: 12px; }
  `]
})
export class EthernetLinkComponent implements OnInit, OnDestroy {
  ports: Port[] = [];
  port?: Port;
  samples: {tx: number; rx: number}[] = [];
  message = 'Reading Ethernet interfaces…';
  private selected = '';
  private previous?: {port: Port; time: number};
  private polling?: Subscription;
  get latest() { return this.samples[this.samples.length - 1]; }

  constructor(private http: HttpClient) {}
  ngOnInit(): void {
    this.polling = timer(0, 2000).pipe(exhaustMap(() =>
      this.http.get<Port[]>('/api/network/ethernet-status').pipe(catchError(() => of(null)))
    )).subscribe(ports => {
      this.message = ports ? 'No Ethernet port detected.' : 'Ethernet status unavailable.';
      this.ports = ports ?? [];
      this.selectPort(this.ports.find(p => p.name === this.selected)?.name ??
        this.ports.find(p => p.state === 'up')?.name ?? this.ports[0]?.name ?? '');
    });
  }
  ngOnDestroy(): void { this.polling?.unsubscribe(); }

  selectPort(name: string): void {
    this.selected = name;
    this.port = this.ports.find(p => p.name === name);
    const now = performance.now();
    const last = this.previous;
    const port = this.port;
    if (port && last && last.port.name === name && port.state === 'up' && last.port.state === 'up' &&
        port.txBytes != null && port.rxBytes != null && last.port.txBytes != null && last.port.rxBytes != null &&
        port.txBytes >= last.port.txBytes && port.rxBytes >= last.port.rxBytes && now > last.time) {
      const factor = 0.008 / (now - last.time);
      this.samples = [...this.samples.slice(-29), {
        tx: (port.txBytes - last.port.txBytes) * factor,
        rx: (port.rxBytes - last.port.rxBytes) * factor
      }];
    } else {
      this.samples = [];
    }
    this.previous = port ? {port, time: now} : undefined;
  }
  points(key: 'tx' | 'rx'): string {
    const peak = Math.max(1, ...this.samples.map(s => Math.max(s.tx, s.rx)));
    return this.samples.map((s, i) => (300 * i / (this.samples.length - 1)) + ',' + (71 - 70 * s[key] / peak)).join(' ');
  }
}
