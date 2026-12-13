import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DicomService } from './dicom.service';

describe('DicomService', () => {
  let service: DicomService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DicomService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the DICOM upload and study endpoints', () => {
    const file = new File(['dicom'], 'study.dcm', { type: 'application/dicom' });
    service.upload('patient', file).subscribe();
    const upload = http.expectOne(`${environment.apiUrl}/dicom/upload`);
    expect(upload.request.method).toBe('POST');
    expect(upload.request.body.get('patientId')).toBe('patient');
    expect(upload.request.body.get('file').name).toBe(file.name);
    expect(upload.request.body.get('file').size).toBe(file.size);
    upload.flush({});
    service.list().subscribe();
    http.expectOne(`${environment.apiUrl}/dicom`).flush([]);
    service.get('id/one').subscribe();
    http.expectOne(`${environment.apiUrl}/dicom/id%2Fone`).flush({});
    service.update('id', 'Not').subscribe();
    const update = http.expectOne(`${environment.apiUrl}/dicom/id`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ clinicalNotes: 'Not' });
    update.flush({});
    service.download('id').subscribe();
    const download = http.expectOne(`${environment.apiUrl}/dicom/id/download`);
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob());
    service.analyze('id').subscribe();
    const analyze = http.expectOne(`${environment.apiUrl}/dicom/id/analyze`);
    expect(analyze.request.method).toBe('POST');
    analyze.flush({});
    service.delete('id').subscribe();
    const remove = http.expectOne(`${environment.apiUrl}/dicom/id`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });
});
