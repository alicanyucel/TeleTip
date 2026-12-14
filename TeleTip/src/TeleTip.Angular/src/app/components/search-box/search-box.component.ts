import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-search-box',
  imports: [FormsModule],
  template: `
    <div class="search-box">
      <label>{{ label }}
        <input type="search" [ngModel]="query" (ngModelChange)="changeQuery($event)"
          [ngModelOptions]="{ standalone: true }" autocomplete="off">
      </label>
      @if (pageOnly) { <small>Yalnızca yüklenen sayfada arar.</small> }
      @if (query.trim() && count === 0) { <p role="status">Bu aramayla eşleşen kayıt bulunamadı.</p> }
      @if (paginate && count > 0) {
        <div class="toolbar" aria-label="Sayfalama">
          <button type="button" [disabled]="currentPage <= 1" (click)="pageChange.emit(currentPage - 1)">Önceki</button>
          <span>Sayfa {{ currentPage }} / {{ pageCount }} · {{ count }} kayıt</span>
          <button type="button" [disabled]="currentPage >= pageCount" (click)="pageChange.emit(currentPage + 1)">Sonraki</button>
        </div>
      }
    </div>
  `
})
export class SearchBoxComponent {
  @Input() label = 'Listede ara';
  @Input() query = '';
  @Input() count = 0;
  @Input() pageOnly = false;
  @Input() paginate = false;
  @Input() page = 1;
  @Input() pageSize = 10;
  @Output() queryChange = new EventEmitter<string>();
  @Output() pageChange = new EventEmitter<number>();

  get pageCount(): number { return Math.max(1, Math.ceil(this.count / this.pageSize)); }
  get currentPage(): number { return Math.max(1, Math.min(this.page, this.pageCount)); }
  changeQuery(value: string): void {
    this.queryChange.emit(value);
    this.pageChange.emit(1);
  }
}
