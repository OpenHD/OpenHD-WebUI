import { EthernetLinkComponent } from './status/ethernet-link.component';
import { OpenHdMenuComponent } from './openhd-menu.component';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatListModule } from '@angular/material/list';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { NavMenuComponent } from './nav-menu/nav-menu.component';
import { FilesComponent } from './files/files.component';
import { LogsComponent } from './system/logs.component';
import { SystemComponent } from './system/system.component';
import { UpdateComponent } from './update/update.component';
import { FrontpageComponent } from './frontpage/frontpage.component';
import { SettingsComponent } from './settings/settings.component';
import { DeviceSettingsComponent } from './settings/device-settings.component';
import { StatusComponent } from './status/status.component';
import { HardwareComponent } from './hardware/hardware.component';


@NgModule({
    declarations: [
        AppComponent,
        NavMenuComponent,
        OpenHdMenuComponent,
        EthernetLinkComponent,
        FilesComponent,
        SystemComponent,
        LogsComponent,
        UpdateComponent,
        FrontpageComponent,
        SettingsComponent,
        DeviceSettingsComponent,
        StatusComponent,
        HardwareComponent
    ],
    bootstrap: [AppComponent],
    imports: [
        BrowserModule,
        BrowserAnimationsModule,
        AppRoutingModule,
        ReactiveFormsModule,
        FormsModule,
        MatButtonModule,
        MatCardModule,
        MatListModule
    ],
    providers: [
        provideHttpClient(withInterceptorsFromDi())
    ]
})
export class AppModule { }
