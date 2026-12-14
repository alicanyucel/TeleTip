export type UserRole = 'Patient' | 'Doctor' | 'Operator' | 'Admin';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest extends LoginRequest {
  firstName: string;
  lastName: string;
  role: UserRole;
  dateOfBirth?: string;
  phoneNumber?: string;
  specialization?: string;
  licenseNumber?: string;
  doctorRegistrationKey?: string;
  operatorRegistrationKey?: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresAtUtc: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
}