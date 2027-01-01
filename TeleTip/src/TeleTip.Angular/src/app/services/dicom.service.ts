import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { AiAnalysis } from '../models/telecare.model';

export interface DicomStudy {
  id: string;
  patientId: string;
  originalFileName: string;
  studyInstanceUid: string | null;
  seriesInstanceUid: string | null;
  sopInstanceUid: string | null;
  modality: string | null;
  studyDate: string | null;
  seriesDescription: string | null;
  studyDescription: string | null;
  clinicalNotes: string | null;
  status: string;
  aiAnalysisId: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class DicomService {
  private readonly base = `${environment.apiUrl}/dicom`;
  constructor(private readonly http: HttpClient) {}

  list() { return this.http.get<DicomStudy[]>(this.base); }
  get(id: string) { return this.http.get<DicomStudy>(this.url(id)); }
  upload(patientId: string, file: File) {
    const form = new FormData();
    form.append('patientId', patientId);
    form.append('file', file, file.name);
    return this.http.post<DicomStudy>(`${this.base}/upload`, form, { observe: 'events', reportProgress: true });
  }
  sample(kind: 'demo' | 'mr' = 'demo') {
    const filename = kind === 'mr' ? 'synthetic-mr-demo.dcm' : 'synthetic-demo.dcm';
    return this.http.get(`/samples/${filename}`, { responseType: 'blob' });
  }
  update(id: string, clinicalNotes: string | null) {
    return this.http.put<DicomStudy>(this.url(id), { clinicalNotes });
  }
  delete(id: string) { return this.http.delete<void>(this.url(id)); }
  download(id: string) { return this.http.get(`${this.url(id)}/download`, { responseType: 'blob' }); }
  analyze(id: string) { return this.http.post<AiAnalysis>(`${this.url(id)}/analyze`, {}); }
  private url(id: string): string { return `${this.base}/${encodeURIComponent(id)}`; }
}
