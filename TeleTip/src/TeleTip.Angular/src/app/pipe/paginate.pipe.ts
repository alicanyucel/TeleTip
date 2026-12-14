import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'paginate', standalone: true })
export class PaginatePipe implements PipeTransform {
  transform<T>(items: readonly T[], page: number, enabled = true, pageSize = 10): readonly T[] {
    if (!enabled) return items;
    const lastPage = Math.max(1, Math.ceil(items.length / pageSize));
    const currentPage = Number.isFinite(page) ? Math.min(lastPage, Math.max(1, Math.trunc(page))) : 1;
    return items.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  }
}
