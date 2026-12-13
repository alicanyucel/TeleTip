import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from './search-box.component';

@Component({
  imports: [SearchBoxComponent, SearchPipe, PaginatePipe],
  template: `
    <app-search-box [(query)]="query" [(page)]="page" [paginate]="true" [count]="(items | search:query:['name']).length" />
    @for (item of (items | search:query:['name'] | paginate:page); track item.id) { <p>{{ item.name }}</p> }
  `
})
class SearchTestHost {
  query = '';
  page = 1;
  items = Array.from({ length: 15 }, (_, id) => ({ id, name: id === 14 ? 'İZMİR' : `Kayıt ${id}` }));
}

describe('SearchBoxComponent', () => {
  it('paginates the filtered list and resets to page one when the query changes', async () => {
    TestBed.configureTestingModule({ imports: [SearchTestHost] });
    const fixture = TestBed.createComponent(SearchTestHost);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('button');
    expect(fixture.nativeElement.textContent).toContain('Sayfa 1 / 2');
    buttons[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('İZMİR');
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.value = 'izmir';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.page).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('İZMİR');
    expect(fixture.nativeElement.textContent).toContain('Sayfa 1 / 1');
    expect(fixture.nativeElement.textContent).not.toContain('Kayıt 0');
  });
});
