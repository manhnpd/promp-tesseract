import { describe, it, expect } from 'vitest';
import { buildProductionCsp, buildDevCsp } from './csp';

describe('csp', () => {
  it('production: contains the nonce and strict-dynamic', () => {
    const csp = buildProductionCsp('abc123');
    expect(csp).toContain("'nonce-abc123'");
    expect(csp).toContain("'strict-dynamic'");
  });

  it('production: does NOT contain unsafe-inline or unsafe-eval', () => {
    const csp = buildProductionCsp('abc');
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it('production: lists all 3 AI provider origins', () => {
    const csp = buildProductionCsp('abc');
    expect(csp).toContain('https://api.anthropic.com');
    expect(csp).toContain('https://api.openai.com');
    expect(csp).toContain('https://generativelanguage.googleapis.com');
  });

  it('production: lists Stripe origins', () => {
    const csp = buildProductionCsp('abc');
    expect(csp).toContain('https://js.stripe.com');
    expect(csp).toContain('https://hooks.stripe.com');
  });

  it('production: denies framing via frame-ancestors', () => {
    const csp = buildProductionCsp('abc');
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('dev: contains unsafe-inline and unsafe-eval', () => {
    const csp = buildDevCsp();
    expect(csp).toContain("'unsafe-inline'");
    expect(csp).toContain("'unsafe-eval'");
  });

  it('dev: still lists all AI provider origins', () => {
    const csp = buildDevCsp();
    expect(csp).toContain('https://api.anthropic.com');
    expect(csp).toContain('https://api.openai.com');
    expect(csp).toContain('https://generativelanguage.googleapis.com');
  });
});
