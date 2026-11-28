import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-files',
  templateUrl: './files.component.html',
  styleUrls: ['./files.component.css']
})
export class FilesComponent implements OnInit {
  files: ServerFileInfo[] = [];
  loading = true;
  error = '';

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void { this.refresh(); }

  refresh(): void {
    this.loading = true;
    this.error = '';
    this.http.get<ServerFileInfo[]>('api/files').subscribe({
      next: files => { this.files = files; this.loading = false; },
      error: () => { this.error = 'Could not load recordings.'; this.loading = false; }
    });
  }

  onDeleteClick(fileName: string): void {
    if (confirm('Delete ' + fileName + '?')) {
      this.http.delete('api/files/' + encodeURIComponent(fileName)).subscribe({
        next: () => this.refresh(),
        error: () => { this.error = 'Could not delete the recording.'; }
      });
    }
  }
}

interface ServerFileInfo {
  fileName: string;
  downloadPath: string;
  previewPath: string;
}
