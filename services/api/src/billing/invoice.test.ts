import { describe, it, expect } from 'vitest';
import {
  buildInvoice,
  computeGstInclusive,
  financialYearLabel,
  formatInvoiceNumber,
  isGstRegistered,
  renderInvoiceHtml,
} from './invoice';
import type { Payment } from '../store/types';

const payment: Payment = {
  id: 'pay_AbCdEf123456',
  userId: 'user_1',
  amountPaise: 49900,
  currency: 'INR',
  status: 'captured',
  createdAt: new Date('2026-05-01T00:00:00.000Z'),
};

const sellerEnv = {
  SELLER_NAME: 'Monkey AI Pvt Ltd',
  SELLER_ADDRESS: 'Bengaluru, Karnataka',
  GSTIN: '29ABCDE1234F1Z5',
  SELLER_STATE_CODE: '29',
  GST_RATE_PERCENT: '18',
} as unknown as NodeJS.ProcessEnv;

describe('GST invoice math', () => {
  it('back-calculates GST from a tax-inclusive amount', () => {
    const gst = computeGstInclusive(49900, 18);
    expect(gst.taxableValuePaise).toBe(42288);
    expect(gst.gstPaise).toBe(7612);
    expect(gst.cgstPaise).toBe(3806);
    expect(gst.sgstPaise).toBe(3806);
    expect(gst.igstPaise).toBe(0);
    expect(gst.totalPaise).toBe(49900);
  });

  it('uses IGST for inter-state supply', () => {
    const gst = computeGstInclusive(49900, 18, true);
    expect(gst.igstPaise).toBe(7612);
    expect(gst.cgstPaise).toBe(0);
    expect(gst.sgstPaise).toBe(0);
  });

  it('handles zero GST rate', () => {
    const gst = computeGstInclusive(10000, 0);
    expect(gst.taxableValuePaise).toBe(10000);
    expect(gst.gstPaise).toBe(0);
  });
});

describe('invoice numbering', () => {
  it('uses the Indian financial year (IST)', () => {
    expect(financialYearLabel(new Date('2026-04-01T00:00:00Z'))).toBe('26-27');
    expect(financialYearLabel(new Date('2026-03-31T00:00:00Z'))).toBe('25-26');
    expect(financialYearLabel(new Date('2026-03-31T20:00:00Z'))).toBe('26-27');
  });

  it('is deterministic and sanitized', () => {
    const a = formatInvoiceNumber('pay_AbCdEf123456', payment.createdAt);
    const b = formatInvoiceNumber('pay_AbCdEf123456', payment.createdAt);
    expect(a).toBe(b);
    expect(a).toBe('MAI/26-27/CDEF123456');
  });
});

describe('buildInvoice / renderInvoiceHtml', () => {
  it('builds an invoice with seller details and GST breakdown', () => {
    const invoice = buildInvoice(payment, { userId: 'user_1', email: 'buyer@test.com' }, sellerEnv);
    expect(invoice.invoiceNumber).toBe('MAI/26-27/CDEF123456');
    expect(invoice.seller.gstin).toBe('29ABCDE1234F1Z5');
    expect(invoice.documentType).toBe('tax-invoice');
    expect(invoice.title).toBe('Tax Invoice');
    expect(invoice.gst?.totalPaise).toBe(49900);
    expect(invoice.gst?.cgstPaise).toBe(3806);
  });

  it('renders printable HTML and escapes user input', () => {
    const invoice = buildInvoice(
      payment,
      { userId: 'user_1', email: '<script>alert(1)</script>@test.com' },
      sellerEnv
    );
    const html = renderInvoiceHtml(invoice);
    expect(html).toContain('Tax Invoice');
    expect(html).toContain(invoice.invoiceNumber);
    expect(html).toContain('29ABCDE1234F1Z5');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('non-GST invoices (GST_REGISTERED=false)', () => {
  it('parses the GST_REGISTERED flag', () => {
    expect(isGstRegistered({} as NodeJS.ProcessEnv)).toBe(true);
    expect(isGstRegistered({ GST_REGISTERED: 'true' } as NodeJS.ProcessEnv)).toBe(true);
    expect(isGstRegistered({ GST_REGISTERED: 'false' } as NodeJS.ProcessEnv)).toBe(false);
    expect(isGstRegistered({ GST_REGISTERED: 'FALSE' } as NodeJS.ProcessEnv)).toBe(false);
    expect(isGstRegistered({ GST_REGISTERED: '0' } as NodeJS.ProcessEnv)).toBe(false);
    expect(isGstRegistered({ GST_REGISTERED: 'no' } as NodeJS.ProcessEnv)).toBe(false);
  });

  it('builds a plain commercial invoice without GSTIN or GST calculation', () => {
    const env = { ...sellerEnv, GST_REGISTERED: 'false' } as unknown as NodeJS.ProcessEnv;
    const invoice = buildInvoice(payment, { userId: 'user_1', email: 'buyer@test.com' }, env);
    expect(invoice.documentType).toBe('invoice');
    expect(invoice.title).toBe('Invoice');
    expect(invoice.gstRegistered).toBe(false);
    expect(invoice.gst).toBeUndefined();
    expect(invoice.seller.gstin).toBe('');
    expect(invoice.seller.stateCode).toBe('');
    expect(invoice.amountPaise).toBe(49900);
  });

  it('does not require GSTIN or state codes when disabled', () => {
    const invoice = buildInvoice(
      payment,
      { userId: 'user_1' },
      { GST_REGISTERED: 'false' } as unknown as NodeJS.ProcessEnv
    );
    expect(invoice.gst).toBeUndefined();
    expect(invoice.seller.gstin).toBe('');
    const html = renderInvoiceHtml(invoice);
    expect(html).toContain('<h1>Invoice</h1>');
    expect(html).not.toContain('Tax Invoice');
    expect(html).not.toContain('GSTIN');
    expect(html).not.toContain('GST');
  });

  it('renders a total without any CGST/SGST/IGST rows', () => {
    const env = { ...sellerEnv, GST_REGISTERED: 'false' } as unknown as NodeJS.ProcessEnv;
    const html = renderInvoiceHtml(
      buildInvoice(payment, { userId: 'user_1', email: 'buyer@test.com' }, env)
    );
    expect(html).toContain('<h1>Invoice</h1>');
    expect(html).toContain('Rs. 499.00');
    expect(html).toContain('monkey.ai Pro');
    expect(html).not.toContain('Tax Invoice');
    expect(html).not.toContain('GSTIN');
    expect(html).not.toContain('CGST');
    expect(html).not.toContain('SGST');
    expect(html).not.toContain('IGST');
    expect(html).not.toContain('GST');
  });
});
