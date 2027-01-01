import { NgModule, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { provideToastr } from 'ngx-toastr';
import { AppRoutingModule } from './app-routing-module';
import { App } from './app';
import { LoginComponent } from './components/login/login.component';
import { FooterComponent } from './components/footer/footer.component';
import { CalendarOverlayComponent } from './components/calendar-overlay/calendar-overlay.component';
import { GestureLogoutComponent } from './components/gesture-logout/gesture-logout.component';
import { authInterceptor } from './interceptors/auth.interceptor';
import { TranslatePipe } from './pipe/translate.pipe';

@NgModule({
  declarations: [
    App,
    LoginComponent,
    GestureLogoutComponent
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    FormsModule,
    TranslatePipe,
    FooterComponent,
    CalendarOverlayComponent
  ],
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection(),
    provideAnimations(),
    provideHttpClient(withXhr(), withInterceptors([authInterceptor])),
    provideToastr({ positionClass: 'toast-bottom-right', preventDuplicates: true }),
  ],
  bootstrap: [App]
})
export class AppModule { }
