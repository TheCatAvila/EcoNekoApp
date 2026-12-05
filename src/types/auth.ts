import type { ConsentDecision } from './consent';

// Espeja UserDto del backend
export interface User {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  isEmailVerified?: boolean;
}

// Espeja AuthResponseDto
export interface AuthResponse {
  token: string;
  user: User;
  /** true solo si el login con Google acaba de crear la cuenta */
  isNewUser?: boolean;
  /** Solo para la app (cabecera X-EcoNeko-Client): renueva la sesión cuando el token vence. */
  refreshToken?: string | null;
  refreshTokenExpiresAt?: string | null;
}

// Espeja GoogleLoginDto
export interface GoogleLoginRequest {
  idToken: string;
  /** Solo se exigen si la cuenta es nueva (si faltan, la API responde 403 CONSENT_REQUIRED). */
  consents?: ConsentDecision[];
}

// Espejan los DTOs de EcoNekoApi.Application.Dtos.Auth
export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  /** Consentimientos marcados (deben venir aceptados todos los obligatorios). */
  consents: ConsentDecision[];
}

export interface VerifyEmailRequest {
  email: string;
  code: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  code: string;
  newPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
