import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/middleware';
import { ApiError, unauthorized } from '../errors';
import type { Deps } from './deps';
import { reconcileEntitlement } from '../billing/razorpay';
import { buildInvoice, renderInvoiceHtml } from '../billing/invoice';

const Checkout = z.object({ email: z.string().email() });

function billingPage(priceInr: number, minutesIncluded: number): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>monkey.ai — Upgrade</title>
<style>
  body{margin:0;font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#0f0f11;color:#f4f4f5;display:flex;align-items:center;justify-content:center;min-height:100vh}
  .card{background:#1a1a1e;border:1px solid #2a2a30;border-radius:16px;padding:28px 30px;max-width:380px;width:90%}
  h1{font-size:20px;margin:0 0 6px} p{color:#a1a1aa;font-size:13px;margin:0 0 16px}
  .price{font-size:34px;font-weight:700;margin:8px 0 2px} .price span{font-size:14px;color:#a1a1aa;font-weight:400}
  input{width:100%;box-sizing:border-box;background:#0c0c0e;border:1px solid #2a2a30;color:#f4f4f5;border-radius:9px;padding:10px;font-size:14px;margin-bottom:12px}
  button{width:100%;background:#f43f5e;color:#fff;border:0;border-radius:9px;padding:12px;font-size:14px;font-weight:600;cursor:pointer}
  .muted{font-size:12px;color:#71717a;margin-top:12px}
</style></head><body>
<div class="card">
  <h1>Upgrade to monkey.ai Pro</h1>
  <p>Unlimited Hinglish dictation, pasted anywhere you type.</p>
  <div class="price">&#8377;${priceInr}<span> / month · up to ${minutesIncluded} minutes</span></div>
  <input id="email" type="email" placeholder="you@email.com"/>
  <button onclick="go()">Subscribe with Razorpay</button>
  <div class="muted">Secure checkout via Razorpay. Cancel anytime. <a href="/" style="color:#fda4af;text-decoration:none">&larr; monkey.ai</a></div>
</div>
<script>
async function go(){
  var email=(document.getElementById('email').value||'').trim();
  if(!email.includes('@')){alert('Enter your email');return;}
  var r=await fetch('/v1/billing/checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:email})});
  var d=await r.json();
  if(d.shortUrl){location.href=d.shortUrl;} else {alert((d.error&&d.error.message)||'Could not start checkout');}
}
</script>
</body></html>`;
}

const WEBHOOK_MAX_AGE_SECONDS = 600;

function webhookEventId(req: any, raw: string): string {
  const headerId = req.headers['x-razorpay-event-id'];
  if (typeof headerId === 'string' && headerId.trim()) return headerId.trim();
  const body = req.body;
  if (body && typeof body.id === 'string' && body.id) return body.id;
  if (body && typeof body.event_id === 'string' && body.event_id) return body.event_id;
  return 'sha256:' + crypto.createHash('sha256').update(raw).digest('hex');
}

export async function registerBilling(app: FastifyInstance, deps: Deps): Promise<void> {
  const { store, config, billing } = deps;
  const preHandler = authenticate(store, config);

  app.get('/v1/billing/plans', async () => ({
    priceInr: billing.priceInr,
    minutesIncluded: billing.minutesIncluded,
    currency: 'INR',
    configured: billing.isConfigured(),
  }));

  // Authenticated (desktop app): start a subscription for the signed-in user.
  app.post('/v1/billing/subscribe', { preHandler }, async (req) => {
    const auth = req.auth!;
    const user = await store.getUser(auth.userId);
    if (!user) throw unauthorized();
    if (!billing.isConfigured()) {
      throw new ApiError(503, 'billing_not_configured', 'Billing is not configured.');
    }
    return billing.createSubscription(user.email, { userId: user.id });
  });

  // Authenticated: list GST invoices for captured payments.
  app.get('/v1/billing/invoices', { preHandler }, async (req) => {
    const auth = req.auth!;
    const user = await store.getUser(auth.userId);
    if (!user) throw unauthorized();
    const payments = await store.listPayments(auth.userId);
    return {
      invoices: payments.map((p) => buildInvoice(p, { userId: user.id, email: user.email })),
    };
  });

  app.get('/v1/billing/invoices/:id', { preHandler }, async (req, reply) => {
    const auth = req.auth!;
    const id = (req.params as { id: string }).id;
    const payment = await store.getPayment(id);
    if (!payment || payment.userId !== auth.userId) {
      throw new ApiError(404, 'invoice_not_found', 'Invoice not found.');
    }
    const user = await store.getUser(auth.userId);
    const invoice = buildInvoice(payment, { userId: auth.userId, email: user?.email });
    if ((req.query as { format?: string }).format === 'html') {
      reply.type('text/html').send(renderInvoiceHtml(invoice));
      return;
    }
    return invoice;
  });

  // Authenticated (desktop app): reconcile entitlement against local state.
  app.post('/v1/billing/reconcile', { preHandler }, async (req) => {
    const auth = req.auth!;
    const result = await reconcileEntitlement(store, auth.userId);
    const sub = result.subscription;
    const minutesIncluded = sub?.minutesIncluded ?? config.freeMinutes;
    const periodStart =
      sub?.currentPeriodStart ?? new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const usedSeconds = await store.sumUsageSecondsSince(auth.userId, periodStart);
    const usedMinutes = usedSeconds / 60;
    return {
      changed: result.changed,
      subscription: sub
        ? {
            plan: sub.plan,
            status: sub.status,
            minutesIncluded: sub.minutesIncluded,
            currentPeriodStart: sub.currentPeriodStart,
            currentPeriodEnd: sub.currentPeriodEnd,
          }
        : null,
      entitlement: {
        plan: sub?.plan ?? 'free',
        status: sub?.status ?? 'active',
        minutesIncluded,
        minutesUsed: Number(usedMinutes.toFixed(2)),
        minutesRemaining: Number(Math.max(0, minutesIncluded - usedMinutes).toFixed(2)),
      },
    };
  });

  // Public (web page): start a hosted checkout for an email.
  app.post('/v1/billing/checkout', async (req) => {
    const body = Checkout.parse(req.body);
    if (!billing.isConfigured()) {
      throw new ApiError(503, 'billing_not_configured', 'Billing is not configured.');
    }
    return billing.createSubscription(body.email);
  });

  app.post('/v1/webhooks/razorpay', async (req) => {
    const sig = (req.headers['x-razorpay-signature'] as string | undefined) ?? null;
    const raw = ((req as any).rawBody as string | undefined) ?? '';
    if (!billing.verifyWebhook(raw, sig)) {
      throw new ApiError(400, 'invalid_signature', 'Invalid webhook signature.');
    }

    const body = req.body as any;
    const createdAt = typeof body?.created_at === 'number' ? body.created_at : undefined;
    if (createdAt !== undefined) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - createdAt > WEBHOOK_MAX_AGE_SECONDS) {
        throw new ApiError(400, 'stale_webhook', 'Webhook timestamp is outside the replay window.');
      }
    }

    const eventId = webhookEventId(req, raw);
    if (await store.hasProcessedEvent(eventId)) {
      return { received: true, duplicate: true };
    }
    await billing.applyEvent(body, store);
    await store.markEventProcessed(eventId);
    return { received: true };
  });

  app.get('/billing', async (_req, reply) => {
    reply.type('text/html').send(billingPage(billing.priceInr, billing.minutesIncluded));
  });
}
