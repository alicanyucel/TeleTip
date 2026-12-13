import { describe, expect, it } from 'vitest';
import { SearchPipe } from './search.pipe';
import { PaginatePipe } from './paginate.pipe';

describe('SearchPipe and PaginatePipe', () => {
  it('matches Turkish and English casing using only the requested fields', () => {
    const items = [
      { title: 'İZMİR IŞIK', note: null, hidden: 'gizli' },
      { title: 'ALICE', note: 'Tansiyon', hidden: '' }
    ];
    const search = new SearchPipe();
    expect(search.transform(items, 'izmir ışık', ['title'])).toEqual([items[0]]);
    expect(search.transform(items, 'alice', ['title'])).toEqual([items[1]]);
    expect(search.transform(items, 'TANSİYON', ['note'])).toEqual([items[1]]);
    expect(search.transform(items, 'gizli', ['title', 'note'])).toEqual([]);
    expect(search.transform(items, '  ', ['title'])).toBe(items);
  });

  it('filters before pagination and clamps a page when results shrink', () => {
    const items = Array.from({ length: 21 }, (_, index) => ({ name: index % 2 ? `Ortak ${index}` : `Diğer ${index}` }));
    const filtered = new SearchPipe().transform(items, 'ORTAK', ['name']);
    const page = new PaginatePipe();
    expect(filtered).toHaveLength(10);
    expect(page.transform(filtered, 3)).toEqual(filtered);
    expect(page.transform(items, 2)).toEqual(items.slice(10, 20));
    expect(page.transform(items, 3)).toEqual(items.slice(20));
    expect(page.transform(items, 1, false)).toBe(items);
  });
});
