import { NgModule } from '@angular/core';
// @ts-ignore Angular router declarations in this environment are resolved incorrectly
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { RegisterComponent } from './components/register/register.component';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { authGuard } from './guard/auth.guard';
import { ListComponent } from './components/list/list.component';
import { SymptomsComponent } from './components/symptoms/symptoms.component';
import { ConsultationCreateComponent } from './components/consultation-create/consultation-create.component';
import { ConsultationDetailComponent } from './components/consultation-detail/consultation-detail.component';
import { NotFoundComponent } from './components/not-found/not-found.component';
import { CareTasksComponent } from './components/care-tasks/care-tasks.component';
import { PrivacyComponent } from './components/privacy/privacy.component';
import { ProductsComponent } from './components/products/products.component';
import { SubscriptionsComponent } from './components/subscriptions/subscriptions.component';
import { WaitlistComponent } from './components/waitlist/waitlist.component';
import { IoTDevicesComponent } from './components/iot-devices/iot-devices.component';
import { ProfileComponent } from './components/profile/profile.component';
import { EmergencyComponent } from './components/emergency/emergency.component';
import { DicomComponent } from './components/dicom/dicom.component';
import { CareConferencesComponent } from './components/care-conferences/care-conferences.component';

const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'profile', component: ProfileComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'emergency', component: EmergencyComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor', 'Operator'] } },
  { path: 'dicom', component: DicomComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'radiology', loadComponent: () => import('./components/radiology/radiology.component').then(module => module.RadiologyComponent), canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'patients', component: ListComponent, canActivate: [authGuard], data: { title: 'Hastalarım', resource: 'patients', roles: ['Doctor'] } },
  { path: 'doctors', component: ListComponent, canActivate: [authGuard], data: { title: 'Doktorlar', resource: 'doctors', roles: ['Patient', 'Doctor'] } },
  { path: 'consultations/new', component: ConsultationCreateComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'consultations/:id', component: ConsultationDetailComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'consultations', component: ListComponent, canActivate: [authGuard], data: { title: 'Görüşmeler', resource: 'consultations', roles: ['Patient', 'Doctor'] } },
  { path: 'waitlist', component: WaitlistComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'devices', component: ListComponent, canActivate: [authGuard], data: { title: 'Cihazlar', resource: 'devices', roles: ['Patient', 'Doctor'] } },
  { path: 'iot-devices', component: IoTDevicesComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'measurements', component: ListComponent, canActivate: [authGuard], data: { title: 'Ölçümler', resource: 'measurements', roles: ['Patient', 'Doctor'] } },
  { path: 'measurement-insights', loadComponent: () => import('./components/measurement-insights/measurement-insights.component').then(module => module.MeasurementInsightsComponent), canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'prescriptions', component: ListComponent, canActivate: [authGuard], data: { title: 'Reçeteler', resource: 'prescriptions', roles: ['Patient', 'Doctor'] } },
  { path: 'reports', component: ListComponent, canActivate: [authGuard], data: { title: 'Raporlar', resource: 'reports', roles: ['Patient', 'Doctor'] } },
  { path: 'analyses', component: ListComponent, canActivate: [authGuard], data: { title: 'Analizler', resource: 'analyses', roles: ['Patient', 'Doctor'] } },
  { path: 'notifications', loadComponent: () => import('./components/notifications/notifications.component').then(module => module.NotificationsComponent), canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'care-tasks', component: CareTasksComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'care-conferences', component: CareConferencesComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'care-plans', loadComponent: () => import('./components/care-plans/care-plans.component').then(module => module.CarePlansComponent), canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'symptoms', component: SymptomsComponent, canActivate: [authGuard], data: { roles: ['Patient'] } },
  { path: 'privacy', component: PrivacyComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'products', component: ProductsComponent, canActivate: [authGuard] },
  { path: 'subscriptions/success', component: SubscriptionsComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'], result: 'success' } },
  { path: 'subscriptions/failure', component: SubscriptionsComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'], result: 'failure' } },
  { path: 'subscriptions', component: SubscriptionsComponent, canActivate: [authGuard], data: { roles: ['Patient', 'Doctor'] } },
  { path: 'not-found', component: NotFoundComponent },
  { path: '**', redirectTo: 'not-found' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
