import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResponse, Role } from './models';

const KEY = 'proplanning.session';

function restore(): AuthResponse | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class Session {
  private readonly router = inject(Router);
  readonly current = signal<AuthResponse | null>(restore());

  home = () => (this.current()?.user.role === 'EMPLOYEE' ? '/mon-planning' : '/planning');

  open(auth: AuthResponse) {
    localStorage.setItem(KEY, JSON.stringify(auth));
    this.current.set(auth);
    return this.router.navigateByUrl(this.home());
  }

  close() {
    localStorage.removeItem(KEY);
    this.current.set(null);
    return this.router.navigateByUrl('/connexion');
  }
}

/** Confort de navigation uniquement : le backend doit vérifier chaque droit de son côté. */
export const requireRole = (role: Role): CanActivateFn => () => {
  const session = inject(Session);
  const router = inject(Router);
  const auth = session.current();
  if (!auth) return router.parseUrl('/connexion');
  return auth.user.role === role || router.parseUrl(session.home());
};

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl + '/')) return next(req);
  const session = inject(Session);
  const token = session.current()?.token;
  const request = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(request).pipe(
    tap({
      error: (e: unknown) => {
        if (token && e instanceof HttpErrorResponse && e.status === 401) session.close();
      },
    }),
  );
};
