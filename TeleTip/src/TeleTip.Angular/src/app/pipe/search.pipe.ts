import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'search',
  standalone: true
})
export class SearchPipe implements PipeTransform {
  transform<T>(items: readonly T[], query: string, fields: readonly (keyof T)[]): readonly T[] {
    const term = this.normalize(query.trim());
    if (!term) return items;
    return items.filter(item => fields.some(field => {
      const value = item[field];
      return (typeof value === 'string' || typeof value === 'number') && this.normalize(String(value)).includes(term);
    }));
  }

  private normalize(value: string): string {
    return value.normalize('NFC').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i');
  }
}
