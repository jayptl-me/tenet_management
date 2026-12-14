import { describe, expect, it } from 'bun:test';
import { parseTargetIds } from './target-ids';

describe('parseTargetIds', () => {
  it('returns an empty array for undefined or blank strings', () => {
    expect(parseTargetIds(undefined)).toEqual([]);
    expect(parseTargetIds('')).toEqual([]);
    expect(parseTargetIds('   ')).toEqual([]);
    expect(parseTargetIds(', , ,')).toEqual([]);
  });

  it('splits comma-separated IDs and trims surrounding whitespace', () => {
    expect(parseTargetIds('507f1f77bcf86cd799439011')).toEqual(['507f1f77bcf86cd799439011']);
    expect(parseTargetIds(' id-1 , id-2 , id-3 ')).toEqual(['id-1', 'id-2', 'id-3']);
  });

  it('drops empty segments caused by leading, trailing, or repeated commas', () => {
    expect(parseTargetIds(',id-1,,id-2,')).toEqual(['id-1', 'id-2']);
  });
});
