import { describe, expect, it } from 'bun:test';
import { findInvalidPhotoLine, parsePhotoUrls } from './photo-urls';

describe('parsePhotoUrls', () => {
  it('returns an empty array for undefined or blank input', () => {
    expect(parsePhotoUrls(undefined)).toEqual([]);
    expect(parsePhotoUrls('')).toEqual([]);
    expect(parsePhotoUrls('   \n\n  ')).toEqual([]);
  });

  it('splits non-empty lines and trims surrounding whitespace', () => {
    const input = '  https://example.com/a.jpg  \n\nhttp://example.com/b.png\n  ';
    expect(parsePhotoUrls(input)).toEqual([
      'https://example.com/a.jpg',
      'http://example.com/b.png',
    ]);
  });
});

describe('findInvalidPhotoLine', () => {
  it('returns -1 when input is empty or all non-empty lines are valid http(s) URLs', () => {
    expect(findInvalidPhotoLine(undefined)).toBe(-1);
    expect(findInvalidPhotoLine('')).toBe(-1);
    expect(findInvalidPhotoLine('\n  \n')).toBe(-1);
    expect(
      findInvalidPhotoLine('https://cdn.example.com/1.jpg\n\nhttp://cdn.example.com/2.png\n   \n'),
    ).toBe(-1);
  });

  it('preserves 1-based raw textarea line numbers across leading and intermediate blank lines', () => {
    const input = '\nhttps://cdn.example.com/1.jpg\n\nnot-a-url\nhttps://cdn.example.com/2.jpg';
    expect(findInvalidPhotoLine(input)).toBe(4);
  });

  it('handles CRLF line endings and trailing blank lines accurately', () => {
    const input = 'https://cdn.example.com/1.jpg\r\n\r\nftp://cdn.example.com/bad.jpg\r\n\r\n';
    expect(findInvalidPhotoLine(input)).toBe(3);
  });

  it('rejects non-http(s) protocols such as javascript: and data:', () => {
    expect(findInvalidPhotoLine('javascript:alert(1)')).toBe(1);
    expect(findInvalidPhotoLine('https://example.com/ok.jpg\ndata:image/png;base64,abc')).toBe(2);
  });
});
