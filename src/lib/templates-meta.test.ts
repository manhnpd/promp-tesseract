import { describe, it, expect } from 'vitest';
import {
  getDifficultyStars,
  getLanguageFlag,
  getLanguageLabel,
} from '@/lib/templates-meta';

describe('getDifficultyStars', () => {
  it('renders 5 glyphs at all levels', () => {
    expect(getDifficultyStars(1)).toBe('★☆☆☆☆');
    expect(getDifficultyStars(2)).toBe('★★☆☆☆');
    expect(getDifficultyStars(3)).toBe('★★★☆☆');
    expect(getDifficultyStars(4)).toBe('★★★★☆');
    expect(getDifficultyStars(5)).toBe('★★★★★');
  });

  it('clamps out-of-range inputs', () => {
    expect(getDifficultyStars(0 as 1)).toBe('☆☆☆☆☆');
    expect(getDifficultyStars(9 as 5)).toBe('★★★★★');
  });
});

describe('getLanguageFlag', () => {
  it('maps language codes to flags', () => {
    expect(getLanguageFlag('vi')).toBe('🇻🇳');
    expect(getLanguageFlag('en')).toBe('🇬🇧');
    expect(getLanguageFlag('both')).toBe('🌐');
  });
});

describe('getLanguageLabel', () => {
  it('maps language codes to human labels', () => {
    expect(getLanguageLabel('vi')).toBe('Tiếng Việt');
    expect(getLanguageLabel('en')).toBe('English');
    expect(getLanguageLabel('both')).toBe('Song ngữ');
  });
});