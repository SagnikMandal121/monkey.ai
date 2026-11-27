import type { ApiConfig } from '../config';
import type { Store } from '../store/types';
import type { Transcriber } from '../transcriber';
import type { BillingService } from '../billing/razorpay';

export interface Deps {
  store: Store;
  transcriber: Transcriber;
  config: ApiConfig;
  billing: BillingService;
}
