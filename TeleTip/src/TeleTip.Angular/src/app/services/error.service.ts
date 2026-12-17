import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { LanguageService } from './language.service';

@Injectable({ providedIn: 'root' })
export class ErrorService {
  constructor(private readonly toastr: ToastrService, private readonly language: LanguageService) {}

  show(error: unknown): void {
    let message = 'Beklenmeyen bir hata oluştu.';
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) message = 'Sunucuya ulaşılamıyor.';
      else if (typeof error.error === 'string' && error.error) message = error.error;
      else if (typeof error.error?.detail === 'string') message = error.error.detail;
      else if (typeof error.error?.title === 'string') message = error.error.title;
      else if (error.status === 401) message = 'Oturum geçersiz veya süresi dolmuş.';
      else if (error.status === 403) message = 'Bu işlem için yetkiniz yok.';
      else message = `İstek başarısız oldu (${error.status}).`;
    } else if (error instanceof Error) {
      message = error.message;
    }
    this.toastr.error(this.language.translate(message), this.language.translate('Hata'));
  }
}
