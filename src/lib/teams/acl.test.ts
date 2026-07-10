import { describe, it, expect } from 'vitest';
import { rolePermits } from '@/lib/teams/acl';

describe('rolePermits', () => {
  it('owner can do everything', () => {
    expect(rolePermits('owner', 'read')).toBe(true);
    expect(rolePermits('owner', 'write')).toBe(true);
    expect(rolePermits('owner', 'admin')).toBe(true);
  });

  it('admin can read + write + admin', () => {
    expect(rolePermits('admin', 'read')).toBe(true);
    expect(rolePermits('admin', 'write')).toBe(true);
    expect(rolePermits('admin', 'admin')).toBe(true);
  });

  it('member can read + write but not admin', () => {
    expect(rolePermits('member', 'read')).toBe(true);
    expect(rolePermits('member', 'write')).toBe(true);
    expect(rolePermits('member', 'admin')).toBe(false);
  });

  it('viewer can only read', () => {
    expect(rolePermits('viewer', 'read')).toBe(true);
    expect(rolePermits('viewer', 'write')).toBe(false);
    expect(rolePermits('viewer', 'admin')).toBe(false);
  });
});