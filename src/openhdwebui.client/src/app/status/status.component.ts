import { ActivatedRoute } from '@angular/router';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-status',
  templateUrl: './status.component.html',
  styleUrls: ['./status.component.css']
})
export class StatusComponent implements OnInit, OnDestroy {
  status?: IOpenHdStatus;
  partitionReport?: PartitionReport;
  partitionError = '';
  resizeError = '';
  isLoading = true;
  lastError = '';
  rfControlSaving = false;
  rfControlError = '';
  rfControlSuccess = '';
  rfControlDebug?: RfControlDebugInfo;
  showRfDebug = false;
  rfControlForm: RfControlForm = {
    interfaceName: '',
    frequencyMhz: '',
    channelWidthMhz: '',
    mcsIndex: '',
    powerLevel: ''
  };
  rfInterfaceOptions: RfInterfaceOption[] = [];
  readonly rfChannelOptions: number[] = [
    2312, 2332, 2352, 2372, 2392, 2412, 2432, 2452, 2472, 2484, 2492, 2512,
    2612, 2692, 2712,
    5080, 5100, 5120, 5140, 5160, 5180, 5200, 5220, 5240, 5260, 5280, 5300,
    5320, 5340, 5360, 5380, 5400, 5420, 5440, 5460, 5480, 5500, 5520, 5540,
    5560, 5580, 5600, 5620, 5640, 5660, 5680, 5700, 5720, 5745, 5765, 5785,
    5805, 5825, 5845, 5865, 5885, 5905, 5925, 5945, 5965, 5985, 6005, 6025,
    6045, 6065, 6085
  ];
  // Keep the same slot order as QOpenHD's OpenHD channels 1–7.
  readonly openHdChannels = [5700, 5745, 5785, 5825, 5865, 5260, 5280];
  readonly frequencyGroups = [
    { label: 'OpenHD channels', frequencies: this.openHdChannels },
    { label: '2.4 GHz', frequencies: this.rfChannelOptions.filter(mhz => mhz >= 2412 && mhz <= 2484) },
    { label: '5.8 GHz', frequencies: this.rfChannelOptions.filter(mhz => mhz >= 5180 && mhz <= 5865) },
    { label: 'All frequencies', frequencies: this.rfChannelOptions }
  ];
  frequencyGroup = this.frequencyGroups[0];
  get pendingFrequencyOutsideGroup(): boolean {
    return !!this.rfControlForm.frequencyMhz &&
      !this.frequencyGroup.frequencies.includes(Number(this.rfControlForm.frequencyMhz));
  }

  get hasRfChanges(): boolean {
    return Object.values(this.rfControlForm).some(value => value !== '');
  }

  frequencyLabel(mhz: number): string {
    const slot = this.openHdChannels.indexOf(mhz);
    return this.frequencyGroup === this.frequencyGroups[0] ?
      `OpenHD ${slot + 1} · ${mhz} MHz` : `${mhz} MHz`;
  }

  discardRfChanges(): void {
    this.rfControlForm = {interfaceName: '', frequencyMhz: '', channelWidthMhz: '', mcsIndex: '', powerLevel: ''};
    this.rfControlError = '';
    this.rfControlSuccess = '';
  }
  readonly rfBandwidthOptions: number[] = [10, 20];
  readonly rfMcsOptions: number[] = Array.from({ length: 10 }, (_, index) => index);
  rfCurrent: RfCurrentValues = {};
  resizeChoice: 'yes' | 'no' | null = null;
  runMode?: RunModeInfo;
  runModeMessage = '';
  runModeError = '';
  isUpdatingRunMode = false;
  showModeMenu = false;
  private isDestroyed = false;
  private isStreaming = false;
  private readonly partitionColors = [
    '#00c2ff',
    '#ff6d00',
    '#7c4dff',
    '#00e676',
    '#ffd600',
    '#ff1744',
    '#00bfa5',
    '#d500f9'
  ];

  readonly section: string;
  isAir = false;
  platform = '';
  readonly units = [
    {id: 'ground', title: 'Ground station', icon: '\uf519'},
    {id: 'air', title: 'Air unit', icon: '\uf1d8'},
    {id: 'fc', title: 'Flight controller', icon: '\uf2db'}
  ];
  readonly radioRows = [
    ['Platform', '\uf0e8'], ['Version', '\uf013'], ['Link', '\uf0c1'],
    ['System health', '\uf2db'], ['Battery', '\uf2c2'], ['Temperature', '\uf2c9']
  ];
  readonly flightRows = [
    ['Firmware', '\uf2db'], ['Type', '\uf0b1'], ['Flight mode', '\uf1d8'],
    ['System health', '\uf2db'], ['Battery', '\uf2c2'], ['GPS', '\uf3c5']
  ];
  unitValue(unit: string, label: string): string {
    if (this.runMode?.mode === unit) {
      if (label === 'Platform' && this.platform) return this.platform;
      if (label === 'System health' && this.status?.hasData) return this.status.description || this.status.state || this.statusBadge;
    }
    return label === 'Platform' || label === 'Version' ? 'N/A' : 'Not reported';
  }

  constructor(private http: HttpClient, route: ActivatedRoute) {
    this.section = route.snapshot.data['section'] ?? 'status';
  }

  ngOnInit(): void {
    if (this.section === 'link') {
      this.loadWifiInterfaces();
      this.loadRfCurrentSettings();
    } else if (this.section === 'storage') {
      this.loadPartitions();
      this.http.get<{isAir: boolean}>('/api/info/ag-state').subscribe({
        next: info => this.isAir = info.isAir,
        error: () => this.isAir = false
      });
    } else {
      this.http.get<{isAvailable: boolean; platformName: string}>('/api/sysutil/platform').subscribe({
        next: info => this.platform = info.isAvailable ? info.platformName : '',
        error: () => this.platform = ''
      });
      this.refreshStatus();
      this.startStream();
      this.loadRunMode();
    }
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
  }

  get statusBadge(): string {
    if (this.isLoading) {
      return 'Checking';
    }
    if (!this.status?.isAvailable) {
      return 'Offline';
    }
    if (!this.status.hasData) {
      return 'Starting';
    }
    return this.status.hasError ? 'Issue' : 'Ready';
  }

  get statusTitle(): string {
    if (this.isLoading) {
      return 'Checking OpenHD startup status...';
    }
    if (!this.status?.isAvailable) {
      return 'Sysutils socket is not reachable.';
    }
    if (!this.status.hasData) {
      return 'OpenHD is still starting.';
    }
    return this.status.hasError ? 'OpenHD reported an error.' : 'OpenHD is running cleanly.';
  }

  get statusSummary(): string {
    if (this.status?.description) {
      return this.status.description;
    }
    if (this.status?.message) {
      return this.status.message;
    }
    if (this.status?.state) {
      return this.status.state;
    }
    if (!this.status?.isAvailable) {
      return 'Check that openhd_sys_utils is running and the socket is available.';
    }
    return 'Waiting for the first status update from OpenHD.';
  }

  get isPartitioning(): boolean {
    return (this.status?.state ?? '').toLowerCase() === 'partitioning';
  }

  get resizeChoiceLabel(): string {
    if (this.resizeChoice === 'yes') {
      return 'Resize requested';
    }
    if (this.resizeChoice === 'no') {
      return 'Resize skipped';
    }
    return 'No selection yet';
  }

  get runModeLabel(): string {
    if (!this.runMode?.isAvailable) {
      return 'mode unavailable';
    }
    const mode = (this.runMode?.mode ?? 'unknown').toLowerCase();
    if (mode === 'air') {
      return 'Air';
    }
    if (mode === 'ground') {
      return 'Ground';
    }
    if (mode === 'record') {
      return 'Record';
    }
    return mode;
  }

  formatTimestamp(ms?: number): string {
    if (!ms) {
      return '—';
    }
    return new Date(ms).toLocaleTimeString();
  }

  formatBytes(bytes?: number): string {
    if (!bytes || bytes <= 0) {
      return '0 B';
    }
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    let value = bytes;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }
    return `${value.toFixed(value < 10 ? 2 : 1)} ${units[unitIndex]}`;
  }

  segmentPercent(segment: PartitionSegment, disk: PartitionDisk): number {
    if (!disk.sizeBytes || disk.sizeBytes <= 0) {
      return 0;
    }
    return Math.max(0, (segment.sizeBytes / disk.sizeBytes) * 100);
  }

  partitionTypeLabel(part: Partial<PartitionEntry>): string {
    const fstype = (part.fstype ?? '').toLowerCase();
    if (!fstype) {
      return 'Unformatted';
    }
    if (fstype === 'vfat' || fstype === 'fat32' || fstype === 'fat') {
      return 'FAT32';
    }
    return fstype.toUpperCase();
  }

  partitionLabel(part: Partial<PartitionEntry>): string {
    return part.label || '';
  }

  isRecordings(part: Partial<PartitionEntry>): boolean {
    return (part.label ?? '').toLowerCase() === 'recordings';
  }

  resizableLabel(): string {
    const resizable = this.partitionReport?.resizable;
    if (!resizable) {
      return 'No resizable FAT32 partition detected.';
    }
    const typeLabel = resizable.fstype
      ? this.partitionTypeLabel({ fstype: resizable.fstype } as PartitionEntry)
      : 'Unformatted';
    const name = resizable.label ? `${resizable.label} (${typeLabel})` : typeLabel;
    return `Resize ${name} to fill ${this.formatBytes(resizable.freeBytes)} free space?`;
  }

  get showResizePrompt(): boolean {
    return !!this.partitionReport?.resizable;
  }

  get recordingsFreeLabel(): string {
    const free = this.partitionReport?.recordings?.freeBytes ?? 0;
    return this.formatBytes(free);
  }

  partitionColor(device: string | undefined, disk: PartitionDisk): string {
    if (!device) {
      return '#93a4b5';
    }
    const index = disk.partitions.findIndex(part => part.device === device);
    if (index < 0) {
      return '#93a4b5';
    }
    return this.partitionColors[index % this.partitionColors.length];
  }

  segmentStyle(segment: PartitionSegment, disk: PartitionDisk): { [key: string]: string } {
    if (segment.kind === 'free') {
      return {};
    }
    return { backgroundColor: this.partitionColor(segment.device, disk) };
  }

  setResizeChoice(choice: 'yes' | 'no'): void {
    this.resizeChoice = choice;
    this.resizeError = '';
    if (!this.partitionReport?.resizable) {
      this.resizeError = 'No resizable partition detected.';
      return;
    }
    const resize = choice === 'yes';
    this.http.post('/api/partitions/resize', { resize })
      .subscribe({
        next: () => {},
        error: () => {
          this.resizeError = 'Unable to send resize request.';
        }
      });
  }

  setRunMode(mode: 'air' | 'ground' | 'record'): void {
    if (this.isUpdatingRunMode) {
      return;
    }
    const current = (this.runMode?.mode ?? '').toLowerCase();
    if (current === mode) {
      this.showModeMenu = false;
      return;
    }
    this.showModeMenu = false;
    this.isUpdatingRunMode = true;
    this.runModeError = '';
    this.runModeMessage = '';
    this.http.post<RunModeUpdateResponse>('/api/air-ground', { mode })
      .subscribe({
        next: response => {
          this.isUpdatingRunMode = false;
          if (response.ok) {
            this.runModeMessage = response.message ?? 'OpenHD restart requested.';
            this.runMode = {
              isAvailable: true,
              mode: response.mode ?? mode
            };
            return;
          }
          this.runModeError = response.message ?? 'Unable to update mode.';
        },
        error: err => {
          this.isUpdatingRunMode = false;
          this.runModeError = err?.error?.message ?? 'Unable to update mode.';
        }
      });
  }

  toggleModeMenu(): void {
    if (this.isUpdatingRunMode) {
      return;
    }
    this.showModeMenu = !this.showModeMenu;
  }

  private refreshStatus(): void {
    this.http.get<IOpenHdStatus>('/api/status')
      .subscribe({
        next: response => {
          this.applyStatus(response);
          this.isLoading = false;
          this.lastError = '';
        },
        error: () => {
          this.isLoading = false;
          this.lastError = 'Unable to reach the status endpoint. Retrying...';
        }
      });
  }

  private startStream(): void {
    if (this.isStreaming || this.isDestroyed) {
      return;
    }
    this.isStreaming = true;
    const since = this.status?.updatedMs ?? 0;

    this.http.get<IOpenHdStatus>(`/api/status/stream?since=${since}`)
      .subscribe({
        next: response => {
          this.applyStatus(response);
          this.isLoading = false;
          this.lastError = '';
          this.isStreaming = false;
          this.startStream();
        },
        error: () => {
          this.isStreaming = false;
          this.lastError = 'Unable to reach the status endpoint. Retrying...';
          if (!this.isDestroyed) {
            window.setTimeout(() => this.startStream(), 2000);
          }
        }
      });
  }

  private applyStatus(response: IOpenHdStatus): void {
    this.status = response;
  }

  private loadWifiInterfaces(): void {
    this.http.get<WifiInfoDto>('/api/hardware/wifi')
      .subscribe({
        next: response => {
          const options = (response.cards ?? [])
            .map(card => {
              const iface = (card.interfaceName ?? '').trim();
              if (!iface) {
                return null;
              }
              const cardName = (card.cardName ?? '').trim();
              const detectedType = (card.detectedType ?? '').trim();
              const driverName = (card.driverName ?? '').trim();
              const descriptor = cardName || detectedType || driverName;
              const label = descriptor ? `${descriptor} (${iface})` : iface;
              return { value: iface, label };
            })
            .filter((option): option is RfInterfaceOption => option !== null);
          const unique = new Map<string, RfInterfaceOption>();
          options.forEach(option => {
            if (!unique.has(option.value)) {
              unique.set(option.value, option);
            }
          });
          this.rfInterfaceOptions = Array.from(unique.values()).sort((a, b) => a.label.localeCompare(b.label));
        },
        error: () => {
          this.rfInterfaceOptions = [];
        }
      });
  }

  private loadPartitions(): void {
    this.http.get<PartitionReport>('/api/partitions')
      .subscribe({
        next: response => {
          this.partitionReport = response;
          this.partitionError = '';
        },
        error: () => {
          this.partitionError = 'Unable to read partition layout.';
        }
      });
  }

  private loadRfCurrentSettings(): void {
    this.http.get<SettingFileSummary[]>('/api/settings')
      .subscribe({
        next: summaries => {
          const target = summaries.find(item =>
            item.name === 'wifibroadcast_settings.json' &&
            (item.relativePath?.replace(/\\/g, '/').includes('interface') ?? false));
          if (!target) {
            return;
          }
          this.http.get<SettingFileDetail>(`/api/settings/${target.id}`)
            .subscribe({
              next: file => {
                if (!file?.content) {
                  return;
                }
                try {
                  const parsed = JSON.parse(file.content) as Record<string, unknown>;
                  this.applyRfCurrentSettings(parsed);
                } catch {
                  // Ignore invalid JSON.
                }
              }
            });
        }
      });
  }

  private applyRfCurrentSettings(parsed: Record<string, unknown>): void {
    const frequency = this.parseUnknownInt(parsed['wb_frequency']);
    if (frequency !== null) {
      this.rfCurrent.frequencyMhz = frequency;
    }
    const channelWidth = this.parseUnknownInt(parsed['wb_air_tx_channel_width']);
    if (channelWidth !== null) {
      this.rfCurrent.channelWidthMhz = channelWidth;
    }
    const mcsIndex = this.parseUnknownInt(parsed['wb_air_mcs_index']);
    if (mcsIndex !== null) {
      this.rfCurrent.mcsIndex = mcsIndex;
    }
    const powerLevelRaw = this.parseUnknownInt(parsed['wb_tx_power_level']);
    if (powerLevelRaw !== null) {
      this.rfCurrent.powerLevel = this.mapPowerLevel(powerLevelRaw);
    }
  }

  get rfCurrentInterfaceLabel(): string {
    const iface = (this.rfCurrent.interfaceName ?? '').trim();
    if (!iface) {
      return 'Auto';
    }
    const match = this.rfInterfaceOptions.find(option => option.value === iface);
    return match?.label ?? iface;
  }

  get rfCurrentChannelLabel(): string {
    if (this.rfCurrent.frequencyMhz) {
      return `${this.rfCurrent.frequencyMhz} MHz`;
    }
    return 'Unknown';
  }

  get rfCurrentBandwidthLabel(): string {
    if (this.rfCurrent.channelWidthMhz) {
      return `${this.rfCurrent.channelWidthMhz} MHz`;
    }
    return 'Unknown';
  }

  get rfCurrentMcsLabel(): string {
    if (this.rfCurrent.mcsIndex !== undefined && this.rfCurrent.mcsIndex !== null) {
      return `${this.rfCurrent.mcsIndex}`;
    }
    return 'Unknown';
  }

  get rfCurrentPowerLabel(): string {
    const level = (this.rfCurrent.powerLevel ?? '').toLowerCase();
    if (!level) {
      return 'Unknown';
    }
    if (level === 'disabled' || level === 'auto') {
      return 'Disabled';
    }
    return `${level.charAt(0).toUpperCase()}${level.slice(1)}`;
  }

  applyRfControl(): void {
    if (this.rfControlSaving) {
      return;
    }

    const payload: RfControlRequest = {};
    const iface = this.rfControlForm.interfaceName.trim();
    if (iface.length > 0) {
      payload.interfaceName = iface;
    }

    const frequency = this.parseOptionalInt(this.rfControlForm.frequencyMhz);
    if (frequency !== null) {
      payload.frequencyMhz = frequency;
    }

    const width = this.parseOptionalInt(this.rfControlForm.channelWidthMhz);
    if (width !== null) {
      payload.channelWidthMhz = width;
    }

    const mcs = this.parseOptionalInt(this.rfControlForm.mcsIndex);
    if (mcs !== null) {
      payload.mcsIndex = mcs;
    }

    const powerLevel = this.rfControlForm.powerLevel.trim();
    if (powerLevel.length > 0) {
      payload.powerLevel = powerLevel;
    }

    if (Object.keys(payload).length === 0) {
      this.rfControlError = 'Enter at least one value to apply.';
      this.rfControlSuccess = '';
      return;
    }

    this.rfControlSaving = true;
    this.rfControlError = '';
    this.rfControlSuccess = '';
    this.rfControlDebug = undefined;
    this.http.post<RfControlResponse>('/api/status/rf-control', payload)
      .subscribe({
        next: response => {
          this.rfControlSaving = false;
          this.rfControlDebug = response.debug;
          this.showRfDebug = !response.ok;
          if (response.ok) {
            if (payload.interfaceName) {
              this.rfCurrent.interfaceName = payload.interfaceName;
            }
            if (payload.frequencyMhz !== undefined) {
              this.rfCurrent.frequencyMhz = payload.frequencyMhz;
            }
            if (payload.channelWidthMhz !== undefined) {
              this.rfCurrent.channelWidthMhz = payload.channelWidthMhz;
            }
            if (payload.mcsIndex !== undefined) {
              this.rfCurrent.mcsIndex = payload.mcsIndex;
            }
            if (payload.powerLevel) {
              this.rfCurrent.powerLevel = payload.powerLevel.toLowerCase();
            }
            this.discardRfChanges();
            this.rfControlSuccess = response.message || 'RF settings applied.';
          } else {
            this.rfControlError = response.message || 'Unable to apply RF settings.';
          }
        },
        error: () => {
          this.rfControlSaving = false;
          this.rfControlError = 'Unable to reach the RF control endpoint.';
          this.rfControlDebug = undefined;
          this.showRfDebug = true;
        }
      });
  }

  private parseOptionalInt(value: string): number | null {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private parseUnknownInt(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return Math.trunc(value);
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) {
        return null;
      }
      const parsed = Number.parseInt(trimmed, 10);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  private mapPowerLevel(value: number): string {
    switch (value) {
      case 0:
        return 'lowest';
      case 1:
        return 'low';
      case 2:
        return 'mid';
      case 3:
        return 'high';
      case -1:
        return 'disabled';
      default:
        return '';
    }
  }

  private loadRunMode(): void {
    this.http.get<RunModeInfo>('/api/air-ground')
      .subscribe({
        next: response => {
          this.runMode = response;
          this.runModeError = '';
        },
        error: () => {
          this.runModeError = 'Unable to read air/ground mode.';
        }
      });
  }
}

interface IOpenHdStatus {
  isAvailable: boolean;
  hasData: boolean;
  hasError: boolean;
  state?: string;
  description?: string;
  message?: string;
  severity: number;
  updatedMs: number;
}

interface RfControlForm {
  interfaceName: string;
  frequencyMhz: string;
  channelWidthMhz: string;
  mcsIndex: string;
  powerLevel: string;
}

interface RfControlRequest {
  interfaceName?: string;
  frequencyMhz?: number;
  channelWidthMhz?: number;
  mcsIndex?: number;
  powerLevel?: string;
}

interface RfControlResponse {
  ok: boolean;
  message?: string;
  debug?: RfControlDebugInfo;
}

interface RfControlDebugInfo {
  requestPayload?: string;
  responsePayload?: string;
  attempts?: number;
  elapsedMs?: number;
  socketAvailable?: boolean;
}

interface WifiCardInfoDto {
  interfaceName: string;
  cardName?: string;
  detectedType?: string;
  driverName?: string;
}

interface WifiInfoDto {
  cards: WifiCardInfoDto[];
}

interface SettingFileSummary {
  id: string;
  name: string;
  relativePath?: string;
}

interface SettingFileDetail {
  id: string;
  name: string;
  relativePath?: string;
  content: string;
}

interface RfInterfaceOption {
  value: string;
  label: string;
}

interface RfCurrentValues {
  interfaceName?: string;
  frequencyMhz?: number;
  channelWidthMhz?: number;
  mcsIndex?: number;
  powerLevel?: string;
}

interface PartitionReport {
  disks: PartitionDisk[];
  recordings?: RecordingInfo | null;
  resizable?: PartitionResizable | null;
}

interface PartitionDisk {
  name: string;
  sizeBytes: number;
  segments: PartitionSegment[];
  partitions: PartitionEntry[];
}

interface PartitionSegment {
  kind: string;
  device?: string;
  mountpoint?: string;
  fstype?: string;
  label?: string;
  startBytes: number;
  sizeBytes: number;
}

interface PartitionEntry {
  device: string;
  mountpoint?: string;
  fstype?: string;
  label?: string;
  freeBytes?: number;
  startBytes: number;
  sizeBytes: number;
}

interface PartitionResizable {
  device: string;
  label?: string;
  fstype?: string;
  freeBytes: number;
}

interface RecordingInfo {
  freeBytes: number;
  files: string[];
}

interface RunModeInfo {
  isAvailable: boolean;
  mode: string;
}

interface RunModeUpdateResponse {
  ok: boolean;
  message?: string | null;
  mode?: string | null;
}
