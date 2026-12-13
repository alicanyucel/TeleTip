import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export type BlockchainRecordType = 'measurement' | 'prescription' | 'report' | 'analysis';

export interface BlockchainRegistration {
  recordId: string;
  recordType: BlockchainRecordType;
  recordHash: string;
  submitter: string;
  registeredAtUtc: string;
  blockNumber: number;
  isRevoked: boolean;
}

export interface BlockchainNotarization {
  recordId: string;
  recordHash: string;
  transactionHash: string;
  blockNumber: number;
  alreadyRegistered: boolean;
}

@Injectable({ providedIn: 'root' })
export class BlockchainService {
  constructor(private readonly http: HttpClient) {}

  registration(type: BlockchainRecordType, id: string) {
    return this.http.get<BlockchainRegistration>(this.url(type, id));
  }

  notarize(type: BlockchainRecordType, id: string) {
    return this.http.post<BlockchainNotarization>(`${this.url(type, id)}/notarize`, {});
  }

  revoke(type: BlockchainRecordType, id: string) {
    return this.http.delete<BlockchainRegistration>(this.url(type, id));
  }

  private url(type: BlockchainRecordType, id: string): string {
    return `${environment.apiUrl}/blockchain/health-records/${type}/${encodeURIComponent(id)}`;
  }
}
