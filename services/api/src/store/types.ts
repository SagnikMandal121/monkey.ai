export interface User {
  id: string;
  email: string;
  createdAt: Date;
}

export interface Device {
  id: string;
  userId: string;
  name: string;
  createdAt: Date;
}

export interface UsageEvent {
  id: string;
  userId: string;
  seconds: number;
  provider: string;
  createdAt: Date;
}

export interface Subscription {
  userId: string;
  plan: 'free' | 'pro';
  status: 'active' | 'past_due' | 'canceled';
  minutesIncluded: number;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
}

export interface Store {
  /** Backend identifier for health/metrics (e.g. "file" | "memory"). */
  readonly kind?: string;
  upsertUserByEmail(email: string): Promise<User>;
  getUser(id: string): Promise<User | undefined>;
  createDevice(userId: string, name: string): Promise<Device>;
  getDevice(id: string): Promise<Device | undefined>;
  recordUsage(userId: string, seconds: number, provider: string): Promise<UsageEvent>;
  sumUsageSecondsSince(userId: string, since: Date): Promise<number>;
  getSubscription(userId: string): Promise<Subscription | undefined>;
  setSubscription(sub: Subscription): Promise<void>;
}
