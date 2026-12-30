import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { Observable, delay, of, throwError } from 'rxjs';
import { MockError, MockServer } from './mock-server';

// Développement uniquement : ce fichier n'est importé que par environment.development.ts.
const KEY = 'proplanning.mock';

function open(): MockServer {
  const saved = localStorage.getItem(KEY);
  return new MockServer(saved ? JSON.parse(saved) : undefined);
}

export const resetMock = () => localStorage.removeItem(KEY);

export const mockBackend: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  const query = Object.fromEntries(req.params.keys().map((k) => [k, req.params.get(k)!]));
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? null;
  const server = open();
  let result: Observable<HttpResponse<unknown>>;
  try {
    const body = structuredClone(server.handle(req.method, req.url.slice(4), query, req.body, token));
    if (req.method !== 'GET') localStorage.setItem(KEY, JSON.stringify(server.db));
    result = of(new HttpResponse({ status: 200, body }));
  } catch (e) {
    if (!(e instanceof MockError)) throw e;
    return throwError(() => new HttpErrorResponse({ status: e.status, error: { message: e.message }, url: req.url }));
  }
  return result.pipe(delay(120));
};
