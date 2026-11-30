import type { MonolithApi } from '../../electron/types';

export type * from '../../electron/types';

declare global {
  interface Window {
    monolith: MonolithApi;
  }
}
