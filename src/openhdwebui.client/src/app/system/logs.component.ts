import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-logs',
  template: `
    <section class="menu-panel">
      <div class="log-toolbar">
        <label>Log source
          <select [(ngModel)]="source" (ngModelChange)="refresh()">
            <option value="journalctl">System journal · current boot</option>
            <option value="dmesg">Kernel messages</option>
          </select>
        </label>
        <button class="menu-action" type="button" (click)="refresh()"><span class="glyph" aria-hidden="true">&#xf2f1;</span> Refresh</button>
        <a class="menu-action" [href]="url" download><span class="glyph" aria-hidden="true">&#xf019;</span> Download</a>
      </div>
      <p *ngIf="message" role="status">{{message}}</p>
      <pre *ngIf="content" tabindex="0" aria-label="Log output">{{content}}</pre>
    </section>
  `,
  styles: [`
    .log-toolbar { display: flex; align-items: end; flex-wrap: wrap; gap: 8px; }
    label { display: grid; gap: 4px; color: var(--muted); max-width: 100%; }
    a { display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
    .glyph { color: var(--primary-color); }
    p, pre { margin: 12px 0 0; }
    pre { background: var(--background-color); color: var(--text-color); border-radius: 8px;
          padding: 16px; max-height: 65vh; border: 1px solid var(--select-border); line-height: 1.65; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
  `]
})
export class LogsComponent implements OnInit, OnDestroy {
  source = 'journalctl';
  content = '';
  message = '';
  private request?: Subscription;

  constructor(private http: HttpClient) {}
  get url(): string { return '/api/system/get-file/' + this.source; }
  ngOnInit(): void { this.refresh(); }
  ngOnDestroy(): void { this.request?.unsubscribe(); }

  refresh(): void {
    this.request?.unsubscribe();
    this.content = '';
    this.message = 'Loading log…';
    this.request = this.http.get(this.url, {responseType: 'text', observe: 'response'}).subscribe({
      next: response => {
        this.content = response.body ?? '';
        this.message = response.status === 204 ? 'This log is unavailable.' :
          this.content ? '' : 'No entries in this log.';
      },
      error: () => { this.message = 'Could not read this log. Use Refresh to retry.'; }
    });
  }
}
