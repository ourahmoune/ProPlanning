import { mockBackend, resetMock } from '../app/mock/mock-backend';
import { Environment } from './environment.model';

export const environment: Environment = {
  apiUrl: '/api',
  interceptors: [mockBackend],
  demo: {
    accounts: [
      { label: 'Responsable', email: 'responsable@demo.fr', password: 'demo' },
      { label: 'Salariée (Camille)', email: 'camille@demo.fr', password: 'demo' },
    ],
    reset: resetMock,
  },
};
