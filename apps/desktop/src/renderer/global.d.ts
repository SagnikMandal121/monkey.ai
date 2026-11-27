import type { MonkeyBridge } from '../shared/ipc';

declare global {
  interface Window {
    monkey: MonkeyBridge;
  }
}

export {};
