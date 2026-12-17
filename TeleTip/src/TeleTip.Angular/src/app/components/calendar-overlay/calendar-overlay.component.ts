import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../pipe/translate.pipe';

interface CalendarDay {
  day: number;
  month: number;
  year: number;
  currentMonth: boolean;
}

@Component({
  selector: 'app-calendar-overlay',
  imports: [FormsModule, TranslatePipe],
  styles: [`
    .cal-backdrop { position: fixed; inset: 0; z-index: 1300; }
    .cal-popup {
      position: fixed;
      z-index: 1301;
      width: 300px;
      padding: .85rem;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      box-shadow: 0 14px 36px #0004;
      display: grid;
      gap: .65rem;
    }
    .cal-head { display: grid; grid-template-columns: auto 1fr auto auto; align-items: center; gap: .35rem; }
    .cal-nav { width: 30px; height: 30px; border-radius: 6px; border: 1px solid var(--border); background: var(--page-bg); display: grid; place-items: center; font-weight: 700; }
    .cal-select { padding: .3rem .4rem; border-radius: 6px; font-size: .85rem; font-weight: 600; }
    .cal-weekdays, .cal-days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
    .cal-weekdays span { font-size: .75rem; font-weight: 700; color: var(--muted); padding: .2rem 0; }
    .cal-day {
      height: 34px; border: 0; border-radius: 8px; background: transparent; color: var(--text);
      font-size: .86rem; font-weight: 500;
    }
    .cal-day:hover { background: color-mix(in srgb, var(--accent) 14%, var(--surface)); }
    .cal-day.muted { color: var(--muted); opacity: .5; }
    .cal-day.selected { background: var(--primary-bg); color: var(--primary-text); font-weight: 700; }
    .cal-time { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding-top: .45rem; border-top: 1px solid var(--border); font-size: .85rem; }
    .cal-time-inputs { display: flex; align-items: center; gap: .3rem; }
    .cal-time select { width: auto; padding: .25rem .45rem; border-radius: 6px; font-size: .85rem; }
    .cal-foot { display: flex; justify-content: space-between; gap: .4rem; padding-top: .35rem; border-top: 1px solid var(--border); }
    .cal-foot button { padding: .35rem .65rem; border-radius: 6px; border: 1px solid var(--input-border); background: var(--button-bg); font-size: .82rem; font-weight: 600; }
    .cal-foot .cal-ok { background: var(--primary-bg); color: var(--primary-text); border-color: var(--primary-bg); }
  `],
  template: `
    @if (open) {
      <div class="cal-backdrop" (click)="close()"></div>
      <div #popup class="cal-popup" [style.left.px]="left" [style.top.px]="top" (click)="$event.stopPropagation()">
        <div class="cal-head">
          <button type="button" class="cal-nav" (click)="shiftMonth(-1)" [attr.aria-label]="'Önceki ay' | t">‹</button>
          <select class="cal-select" [(ngModel)]="viewMonth" (ngModelChange)="buildGrid()">
            @for (m of months; track $index) {
              <option [ngValue]="$index">{{ m | t }}</option>
            }
          </select>
          <select class="cal-select" [(ngModel)]="viewYear" (ngModelChange)="buildGrid()">
            @for (y of years; track y) {
              <option [ngValue]="y">{{ y }}</option>
            }
          </select>
          <button type="button" class="cal-nav" (click)="shiftMonth(1)" [attr.aria-label]="'Sonraki ay' | t">›</button>
        </div>

        <div class="cal-weekdays">
          <span>{{ 'Pt' | t }}</span><span>{{ 'Sa' | t }}</span><span>{{ 'Ça' | t }}</span><span>{{ 'Pe' | t }}</span><span>{{ 'Cu' | t }}</span><span>{{ 'Ct' | t }}</span><span>{{ 'Pa' | t }}</span>
        </div>

        <div class="cal-days">
          @for (cell of days; track $index) {
            <button type="button" class="cal-day"
              [class.muted]="!cell.currentMonth"
              [class.selected]="isSelected(cell)"
              (click)="pickDay(cell)">
              {{ cell.day }}
            </button>
          }
        </div>

        @if (withTime) {
          <div class="cal-time">
            <span>{{ 'Saat' | t }}</span>
            <div class="cal-time-inputs">
              <select [(ngModel)]="hour" (ngModelChange)="applySelection()">
                @for (h of hours; track h) { <option [ngValue]="h">{{ pad(h) }}</option> }
              </select>
              <strong>:</strong>
              <select [(ngModel)]="minute" (ngModelChange)="applySelection()">
                @for (m of minutes; track m) { <option [ngValue]="m">{{ pad(m) }}</option> }
              </select>
            </div>
          </div>
        }

        <div class="cal-foot">
          <button type="button" (click)="selectToday()">{{ 'Bugün' | t }}</button>
          <button type="button" (click)="clear()">{{ 'Temizle' | t }}</button>
          <button type="button" class="cal-ok" (click)="close()">{{ 'Tamam' | t }}</button>
        </div>
      </div>
    }
  `
})
export class CalendarOverlayComponent implements OnInit, OnDestroy {
  @ViewChild('popup') private popupRef?: ElementRef<HTMLElement>;

  readonly months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  readonly years = Array.from({ length: 121 }, (_, i) => 1920 + i);
  readonly hours = Array.from({ length: 24 }, (_, i) => i);
  readonly minutes = Array.from({ length: 60 }, (_, i) => i);

  open = false;
  withTime = false;
  left = 16;
  top = 16;
  viewYear = new Date().getFullYear();
  viewMonth = new Date().getMonth();
  selectedYear = this.viewYear;
  selectedMonth = this.viewMonth;
  selectedDay = new Date().getDate();
  hour = 9;
  minute = 0;
  days: CalendarDay[] = [];
  private activeInput: HTMLInputElement | null = null;

  private readonly onClick = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.type !== 'date' && target.type !== 'datetime-local') return;
    if (target.disabled || target.readOnly) return;
    event.preventDefault();
    this.openFor(target);
  };

  constructor(private readonly changeDetector: ChangeDetectorRef) {}

  ngOnInit(): void {
    document.addEventListener('click', this.onClick, true);
  }

  ngOnDestroy(): void {
    document.removeEventListener('click', this.onClick, true);
  }

  openFor(input: HTMLInputElement): void {
    this.activeInput = input;
    this.withTime = input.type === 'datetime-local';

    const parsed = this.parseValue(input.value);
    this.selectedYear = parsed.getFullYear();
    this.selectedMonth = parsed.getMonth();
    this.selectedDay = parsed.getDate();
    this.viewYear = this.selectedYear;
    this.viewMonth = this.selectedMonth;
    this.hour = parsed.getHours();
    this.minute = parsed.getMinutes();
    this.buildGrid();

    const rect = input.getBoundingClientRect();
    const popupWidth = 300;
    const popupHeight = this.withTime ? 385 : 340;
    this.left = Math.max(8, Math.min(rect.left, window.innerWidth - popupWidth - 8));
    this.top = rect.bottom + popupHeight <= window.innerHeight - 8
      ? rect.bottom + 6
      : Math.max(8, rect.top - popupHeight - 6);
    this.open = true;
    this.changeDetector.markForCheck();
  }

  shiftMonth(delta: number): void {
    const next = new Date(this.viewYear, this.viewMonth + delta, 1);
    this.viewYear = next.getFullYear();
    this.viewMonth = next.getMonth();
    this.buildGrid();
  }

  buildGrid(): void {
    const firstDay = new Date(this.viewYear, this.viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const startDate = new Date(this.viewYear, this.viewMonth, 1 - startOffset);
    this.days = Array.from({ length: 42 }, (_, idx) => {
      const date = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + idx);
      return {
        day: date.getDate(),
        month: date.getMonth(),
        year: date.getFullYear(),
        currentMonth: date.getMonth() === this.viewMonth
      };
    });
  }

  isSelected(cell: CalendarDay): boolean {
    return cell.year === this.selectedYear && cell.month === this.selectedMonth && cell.day === this.selectedDay;
  }

  pickDay(cell: CalendarDay): void {
    this.selectedYear = cell.year;
    this.selectedMonth = cell.month;
    this.selectedDay = cell.day;
    this.viewYear = cell.year;
    this.viewMonth = cell.month;
    this.buildGrid();
    this.applySelection();
    if (!this.withTime) this.close();
  }

  selectToday(): void {
    const now = new Date();
    this.selectedYear = now.getFullYear();
    this.selectedMonth = now.getMonth();
    this.selectedDay = now.getDate();
    this.viewYear = this.selectedYear;
    this.viewMonth = this.selectedMonth;
    this.hour = now.getHours();
    this.minute = now.getMinutes();
    this.buildGrid();
    this.applySelection();
  }

  clear(): void {
    if (!this.activeInput) return;
    this.activeInput.value = '';
    this.activeInput.dispatchEvent(new Event('input', { bubbles: true }));
    this.activeInput.dispatchEvent(new Event('change', { bubbles: true }));
    this.close();
  }

  close(): void {
    this.open = false;
    this.activeInput = null;
    this.changeDetector.markForCheck();
  }

  applySelection(): void {
    if (!this.activeInput) return;
    const datePart = `${this.selectedYear}-${this.pad(this.selectedMonth + 1)}-${this.pad(this.selectedDay)}`;
    const nextValue = this.withTime
      ? `${datePart}T${this.pad(this.hour)}:${this.pad(this.minute)}`
      : datePart;
    this.activeInput.value = nextValue;
    this.activeInput.dispatchEvent(new Event('input', { bubbles: true }));
    this.activeInput.dispatchEvent(new Event('change', { bubbles: true }));
  }

  pad(value: number): string {
    return value < 10 ? `0${value}` : `${value}`;
  }

  private parseValue(raw: string): Date {
    if (raw) {
      const parsed = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
      if (Number.isFinite(parsed.getTime())) return parsed;
    }
    return new Date();
  }
}
