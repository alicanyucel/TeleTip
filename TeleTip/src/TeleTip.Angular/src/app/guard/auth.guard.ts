import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isDemo() && !auth.getToken()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  const roles: string[] | undefined = route.data['roles'];
  return !roles || roles.includes(auth.session()!.role) ? true : router.createUrlTree(['/dashboard']);
};
