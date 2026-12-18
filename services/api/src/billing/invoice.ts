import type { Payment } from '../store/types';

export interface SellerDetails {
  name: string;
  address: string;
  gstin: string;
  stateCode: string;
  placeOfSupplyStateCode: string;
}

export interface GstBreakdown {
  ratePercent: number;
  taxableValuePaise: number;
  gstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}

export interface Invoice {
  invoiceNumber: string;
  issuedAt: string;
  paymentId: string;
  currency: string;
  description: string;
  seller: SellerDetails;
  buyer: { userId: string; email?: string };
  gst: GstBreakdown;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getSellerDetails(env: NodeJS.ProcessEnv = process.env): SellerDetails {
  const stateCode = env.SELLER_STATE_CODE || '';
  return {
    name: env.SELLER_NAME || 'monkey.ai',
    address: env.SELLER_ADDRESS || '',
    gstin: env.GSTIN || '',
    stateCode,
    placeOfSupplyStateCode: env.PLACE_OF_SUPPLY_STATE_CODE || stateCode,
  };
}

export function getGstRatePercent(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.GST_RATE_PERCENT);
  if (!Number.isFinite(raw) || raw < 0 || raw > 100) return 18;
  return raw;
}

export function financialYearLabel(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const startYear = month >= 3 ? year : year - 1;
  const short = (n: number): string => String(n % 100).padStart(2, '0');
  return `${short(startYear)}-${short(startYear + 1)}`;
}

export function formatInvoiceNumber(paymentId: string, issuedAt: Date): string {
  const suffix = paymentId.replace(/[^a-zA-Z0-9]/g, '').slice(-10).toUpperCase() || '000000';
  return `MAI/${financialYearLabel(issuedAt)}/${suffix}`;
}

/** Back-calculate the GST component from a tax-inclusive charged amount. */
export function computeGstInclusive(
  totalPaise: number,
  ratePercent: number,
  interState = false
): GstBreakdown {
  const total = Math.max(0, Math.round(totalPaise));
  const rate = Math.max(0, ratePercent) / 100;
  const taxableValuePaise = Math.round(total / (1 + rate));
  const gstPaise = total - taxableValuePaise;
  const cgstPaise = interState ? 0 : Math.round(gstPaise / 2);
  const sgstPaise = interState ? 0 : gstPaise - cgstPaise;
  const igstPaise = interState ? gstPaise : 0;
  return {
    ratePercent,
    taxableValuePaise,
    gstPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalPaise: total,
  };
}

export function buildInvoice(
  payment: Payment,
  buyer: { userId: string; email?: string },
  env: NodeJS.ProcessEnv = process.env
): Invoice {
  const seller = getSellerDetails(env);
  const ratePercent = getGstRatePercent(env);
  const interState = !!(
    seller.stateCode &&
    seller.placeOfSupplyStateCode &&
    seller.stateCode !== seller.placeOfSupplyStateCode
  );
  return {
    invoiceNumber: formatInvoiceNumber(payment.id, payment.createdAt),
    issuedAt: payment.createdAt.toISOString(),
    paymentId: payment.id,
    currency: payment.currency || 'INR',
    description: 'monkey.ai Pro — monthly subscription',
    seller,
    buyer,
    gst: computeGstInclusive(payment.amountPaise, ratePercent, interState),
  };
}

function esc(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string
  );
}

function inr(paise: number): string {
  return `Rs. ${(paise / 100).toFixed(2)}`;
}

export function renderInvoiceHtml(invoice: Invoice): string {
  const { seller, buyer, gst } = invoice;
  const taxRows = gst.igstPaise
    ? `<tr><td>IGST (${esc(gst.ratePercent)}%)</td><td>${inr(gst.igstPaise)}</td></tr>`
    : `<tr><td>CGST (${esc(gst.ratePercent / 2)}%)</td><td>${inr(gst.cgstPaise)}</td></tr>
       <tr><td>SGST (${esc(gst.ratePercent / 2)}%)</td><td>${inr(gst.sgstPaise)}</td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<title>Invoice ${esc(invoice.invoiceNumber)}</title>
<style>
  body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:32px;color:#18181b;background:#fff}
  .wrap{max-width:760px;margin:0 auto} h1{font-size:22px;margin:0 0 4px}
  .muted{color:#71717a;font-size:13px} .meta{margin:16px 0 24px;font-size:14px}
  table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}
  th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #e4e4e7}
  td:last-child,th:last-child{text-align:right}
  .total{font-weight:700;font-size:15px}
</style></head><body><div class="wrap">
  <h1>Tax Invoice</h1>
  <div class="muted">Invoice ${esc(invoice.invoiceNumber)} &middot; Issued ${esc(invoice.issuedAt.slice(0, 10))}</div>
  <div class="meta">
    <div><strong>${esc(seller.name)}</strong></div>
    ${seller.address ? `<div class="muted">${esc(seller.address)}</div>` : ''}
    <div class="muted">${seller.gstin ? `GSTIN: ${esc(seller.gstin)}` : 'GSTIN: not configured'}</div>
  </div>
  <div class="meta">
    <div><strong>Billed to</strong></div>
    <div>${esc(buyer.email || buyer.userId)}</div>
    <div class="muted">Payment ID: ${esc(invoice.paymentId)}</div>
  </div>
  <table>
    <thead><tr><th>Description</th><th>Amount</th></tr></thead>
    <tbody>
      <tr><td>${esc(invoice.description)}</td><td>${inr(gst.taxableValuePaise)}</td></tr>
    </tbody>
  </table>
  <table>
    <tbody>
      ${taxRows}
      <tr class="total"><td>Total (inclusive of GST)</td><td>${inr(gst.totalPaise)}</td></tr>
    </tbody>
  </table>
  <p class="muted">Payment reference: ${esc(invoice.paymentId)} &middot; Currency: ${esc(invoice.currency)}</p>
</div></body></html>`;
}
