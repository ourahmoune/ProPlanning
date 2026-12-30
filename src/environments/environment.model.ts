import { HttpInterceptorFn } from '@angular/common/http';

export interface Environment {
  apiUrl: string;
  /** Intercepteurs ajoutés après celui d'authentification (backend simulé en développement). */
  interceptors: HttpInterceptorFn[];
  demo: { accounts: { label: string; email: string; password: string }[]; reset: () => void } | null;
}
