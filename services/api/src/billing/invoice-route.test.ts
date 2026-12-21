import { describe, it, expect, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { MemoryStore } from '../store/memory';
import { RazorpayBilling } from './razorpay';
import { signToken } from '../auth/token';
import type { ApiConfig } from '../config';
import type { Transcriber } from '../transcriber';

const config: ApiConfig = {
  port: 0,
  host: '127.0.0.1',
  jwtSecret: 'test-secret',
  freeMinutes: 60,
  maxAudioBytes: 10_000_000,
  rateLimitWindowMs: 60_000,
  rateLimitMax: 1000,
  tokenTtlSeconds: 3600,
  dataPath: 'test-data/state.json',
};

const fakeTranscriber: Transcriber = async () => ({
  raw: 'r',
  cleaned: 'c',
  usage: { seconds: 1 },
});

const billing = new RazorpayBilling({
  keyId: 'k',
  keySecret: 's',
  webhookSecret: 'w',
  planId: 'p',
  priceInr: 499,
  minutesIncluded: 1000,
});

let app: FastifyInstance | undefined;
afterEach(async () => {
  if (app) await app.close();
  app = undefined;
});

async function setup(): Promise<{ store: MemoryStore; token: string }> {
  const store = new MemoryStore();
  const user = await store.upsertUserByEmail('invoice-route@test.com');
  const device = await store.createDevice(user.id, 'desktop');
  const token = signToken(
    { sub: user.id, dev: device.id, authVersion: 2 },
    config.jwtSecret,
    3600
  );
  await store.recordPayment({
    id: 'pay_route_1',
    userId: user.id,
    amountPaise: 49900,
    currency: 'INR',
    status: 'captured',
    createdAt: new Date('2026-05-01T00:00:00.000Z'),
  });
  return { store, token };
}

describe('invoice routes with GST_REGISTERED=false', () => {
  it('serves a plain commercial invoice (no GSTIN, no CGST/SGST/IGST)', async () => {
    const prev = process.env.GST_REGISTERED;
    process.env.GST_REGISTERED = 'false';
    try {
      const { store, token } = await setup();
      app = await buildApp({ store, transcriber: fakeTranscriber, config, billing });

      const list = await app.inject({
        method: 'GET',
        url: '/v1/billing/invoices',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(list.statusCode).toBe(200);
      const inv = list.json().invoices[0];
      expect(inv.title).toBe('Invoice');
      expect(inv.documentType).toBe('invoice');
      expect(inv.gstRegistered).toBe(false);
      expect(inv.gst).toBeUndefined();
      expect(inv.seller.gstin).toBe('');
      expect(inv.amountPaise).toBe(49900);
      expect(JSON.stringify(inv)).not.toContain('GSTIN');

      const html = await app.inject({
        method: 'GET',
        url: '/v1/billing/invoices/pay_route_1?format=html',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(html.statusCode).toBe(200);
      expect(html.body).toContain('<h1>Invoice</h1>');
      expect(html.body).not.toContain('Tax Invoice');
      expect(html.body).not.toContain('GSTIN');
      expect(html.body).not.toContain('CGST');
      expect(html.body).not.toContain('SGST');
      expect(html.body).not.toContain('IGST');
    } finally {
      if (prev === undefined) delete process.env.GST_REGISTERED;
      else process.env.GST_REGISTERED = prev;
    }
  });

  it('keeps the GST tax-invoice mode when GST_REGISTERED=true', async () => {
    const prev = process.env.GST_REGISTERED;
    process.env.GST_REGISTERED = 'true';
    try {
      const { store, token } = await setup();
      app = await buildApp({ store, transcriber: fakeTranscriber, config, billing });

      const list = await app.inject({
        method: 'GET',
        url: '/v1/billing/invoices',
        headers: { authorization: `Bearer ${token}` },
      });
      const inv = list.json().invoices[0];
      expect(inv.title).toBe('Tax Invoice');
      expect(inv.documentType).toBe('tax-invoice');
      expect(inv.gstRegistered).toBe(true);
      expect(inv.gst.totalPaise).toBe(49900);
      expect(inv.gst.cgstPaise + inv.gst.sgstPaise).toBe(inv.gst.gstPaise);

      const html = await app.inject({
        method: 'GET',
        url: '/v1/billing/invoices/pay_route_1?format=html',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(html.body).toContain('Tax Invoice');
      expect(html.body).toContain('CGST');
      expect(html.body).toContain('SGST');
    } finally {
      if (prev === undefined) delete process.env.GST_REGISTERED;
      else process.env.GST_REGISTERED = prev;
    }
  });
});
