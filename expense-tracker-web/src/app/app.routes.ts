import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './auth.guard';
import { LoginComponent } from './login.component';
import { RegisterComponent } from './register.component';
import { TrackerComponent } from './tracker.component';

export const routes: Routes = [
  { path: '', component: TrackerComponent, canActivate: [authGuard] },
  { path: 'login', component: LoginComponent, canActivate: [guestGuard] },
  { path: 'register', component: RegisterComponent, canActivate: [guestGuard] },
  { path: '**', redirectTo: '' }
];
