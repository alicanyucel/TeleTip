import { NgModule } from '@angular/core';
// @ts-ignore Angular router declarations in this environment are resolved incorrectly
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { ConsultationCreateComponent } from './components/consultation-create/consultation-create.component';
import { ConsultationDetailComponent } from './components/consultation-detail/consultation-detail.component';
import { NotFoundComponent } from './components/not-found/not-found.component';
import { CareTasksComponent } from './components/care-tasks/care-tasks.component';
import { PrivacyComponent } from './components/privacy/privacy.component';
import { ProductsComponent } from './components/products/products.component';
import { WaitlistComponent } from './components/waitlist/waitlist.component';
import { IoTDevicesComponent } from './components/iot-devices/iot-devices.component';
import { ProfileComponent } from './components/profile/profile.component';
import { DicomComponent } from './components/dicom/dicom.component';

const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'login', component: LoginComponent },
  { path: 'register-clinic', loadComponent: () => import('./components/register-clinic/register-clinic.component').then(module => module.RegisterClinicComponent) },
  { path: 'tenant', loadComponent: () => import('./components/tenant/tenant.component').then(module => module.TenantComponent) },
  { path: 'qr-approve', loadComponent: () => import('./components/qr-approve/qr-approve.component').then(module => module.QrApproveComponent) },
  { path: 'register', loadComponent: () => import('./components/register/register.component').then(module => module.RegisterComponent) },
  { path: 'dashboard', loadComponent: () => import('./components/dashboard/dashboard.component').then(module => module.DashboardComponent) },
  { path: 'profile', component: ProfileComponent },
  { path: 'smart-profile', loadComponent: () => import('./components/smart-profile/smart-profile.component').then(module => module.SmartProfileComponent) },
  { path: 'emergency', loadComponent: () => import('./components/emergency/emergency.component').then(module => module.EmergencyComponent) },
  { path: 'emergency/handoff', loadComponent: () => import('./components/emergency-handoff/emergency-handoff.component').then(module => module.EmergencyHandoffComponent) },
  { path: 'dicom', component: DicomComponent },
  { path: 'radiology', loadComponent: () => import('./components/radiology/radiology.component').then(module => module.RadiologyComponent) },
  { path: 'patients', loadComponent: () => import('./components/list/list.component').then(module => module.ListComponent), data: { title: 'Hastalarım', resource: 'patients' } },
  { path: 'patients/:id', loadComponent: () => import('./components/patient-detail/patient-detail.component').then(module => module.PatientDetailComponent) },
  { path: 'doctors', loadComponent: () => import('./components/list/list.component').then(module => module.ListComponent), data: { title: 'Doktorlar', resource: 'doctors' } },
  { path: 'consultations/new', component: ConsultationCreateComponent },
  { path: 'consultations/:id', component: ConsultationDetailComponent },
  { path: 'consultations', loadComponent: () => import('./components/list/list.component').then(module => module.ListComponent), data: { title: 'Görüşmeler', resource: 'consultations' } },
  { path: 'waitlist', component: WaitlistComponent },
  { path: 'devices', redirectTo: 'iot-devices', pathMatch: 'full' },
  { path: 'iot-devices', component: IoTDevicesComponent },
  { path: 'measurements', loadComponent: () => import('./components/list/list.component').then(module => module.ListComponent), data: { title: 'Ölçümler', resource: 'measurements' } },
  { path: 'measurement-insights', loadComponent: () => import('./components/measurement-insights/measurement-insights.component').then(module => module.MeasurementInsightsComponent) },
  { path: 'personality-assessment', loadComponent: () => import('./components/personality-assessment/personality-assessment.component').then(module => module.PersonalityAssessmentComponent) },
  { path: 'prescriptions', loadComponent: () => import('./components/list/list.component').then(module => module.ListComponent), data: { title: 'Reçeteler', resource: 'prescriptions' } },
  { path: 'medication-adherence', loadComponent: () => import('./components/medication-adherence/medication-adherence.component').then(module => module.MedicationAdherenceComponent) },
  { path: 'reports', loadComponent: () => import('./components/list/list.component').then(module => module.ListComponent), data: { title: 'Raporlar', resource: 'reports' } },
  { path: 'analyses', loadComponent: () => import('./components/list/list.component').then(module => module.ListComponent), data: { title: 'Analizler', resource: 'analyses' } },
  { path: 'notifications', loadComponent: () => import('./components/notifications/notifications.component').then(module => module.NotificationsComponent) },
  { path: 'care-tasks', component: CareTasksComponent },
  { path: 'care-conferences', loadComponent: () => import('./components/care-conferences/care-conferences.component').then(module => module.CareConferencesComponent) },
  { path: 'care-plans', loadComponent: () => import('./components/care-plans/care-plans.component').then(module => module.CarePlansComponent) },
  { path: 'symptoms', loadComponent: () => import('./components/symptoms/symptoms.component').then(module => module.SymptomsComponent) },
  { path: 'privacy', component: PrivacyComponent },
  { path: 'products', component: ProductsComponent },
  { path: 'subscriptions/success', loadComponent: () => import('./components/subscriptions/subscriptions.component').then(module => module.SubscriptionsComponent), data: { result: 'success' } },
  { path: 'subscriptions/failure', loadComponent: () => import('./components/subscriptions/subscriptions.component').then(module => module.SubscriptionsComponent), data: { result: 'failure' } },
  { path: 'subscriptions', loadComponent: () => import('./components/subscriptions/subscriptions.component').then(module => module.SubscriptionsComponent) },
  { path: 'not-found', component: NotFoundComponent },
  { path: '**', redirectTo: 'not-found' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
