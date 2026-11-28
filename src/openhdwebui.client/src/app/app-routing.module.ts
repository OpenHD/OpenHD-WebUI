import { OpenHdMenuComponent } from './openhd-menu.component';
import { DeviceSettingsComponent } from './settings/device-settings.component';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LogsComponent } from './system/logs.component';
import { FilesComponent } from './files/files.component';
import { SystemComponent } from './system/system.component';
import { UpdateComponent } from './update/update.component';
import { SettingsComponent } from './settings/settings.component';
import { StatusComponent } from './status/status.component';
import { HardwareComponent } from './hardware/hardware.component';

const routes: Routes = 
[
  { path: '', redirectTo: 'status', pathMatch: 'full' },
  { path: 'status', component: StatusComponent },
  { path: 'files', redirectTo: 'openhd/storage/videos', pathMatch: 'full' },
  { path: 'openhd', component: OpenHdMenuComponent, children: [
    { path: '', redirectTo: 'link', pathMatch: 'full' },
    { path: 'link', component: StatusComponent, data: { section: 'link' } },
    { path: 'storage/videos', component: FilesComponent },
    { path: 'storage', component: StatusComponent, data: { section: 'storage' } },
    { path: 'camera', component: DeviceSettingsComponent, data: { target: '101/100', title: 'Camera' } },
    { path: 'air', component: DeviceSettingsComponent, data: { target: '101/191', title: 'Air' } },
    { path: 'ground', component: DeviceSettingsComponent, data: { target: '100/191', title: 'Ground' } }
  ] },
  { path: 'settings', component: DeviceSettingsComponent },
  { path: 'connect', component: SettingsComponent },
  { path: 'hardware', component: HardwareComponent },
  { path: 'logs', component: LogsComponent },
  { path: 'terminal', component: SystemComponent },
  { path: 'system', redirectTo: 'terminal', pathMatch: 'full' },
  { path: 'update', component: UpdateComponent }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
