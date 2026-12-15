import { resolveScheme } from '../resolveScheme';

describe('resolveScheme', () => {
  it('returns dark when preference is dark regardless of phone scheme', () => {
    expect(resolveScheme('dark', 'light')).toBe('dark');
    expect(resolveScheme('dark', 'dark')).toBe('dark');
    expect(resolveScheme('dark', null)).toBe('dark');
  });

  it('returns light when preference is light regardless of phone scheme', () => {
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('light', 'light')).toBe('light');
    expect(resolveScheme('light', null)).toBe('light');
  });

  it('follows phone scheme when preference is system', () => {
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', 'dark')).toBe('dark');
  });

  it('defaults to dark when system + phone scheme is null', () => {
    expect(resolveScheme('system', null)).toBe('dark');
  });

  it('defaults to dark when system + phone scheme is undefined', () => {
    expect(resolveScheme('system', undefined)).toBe('dark');
  });
});
