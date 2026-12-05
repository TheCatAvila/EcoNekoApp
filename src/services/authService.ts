import { request } from '../lib/apiClient';
import type {
  AuthResponse,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  GoogleLoginRequest,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
  VerifyEmailRequest,
} from '../types/auth';

export const authService = {
  login: (dto: LoginRequest) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: dto }),

  /** Envía el ID token de Google; el backend valida, crea/vincula la cuenta y deja la cookie de sesión. */
  googleLogin: (dto: GoogleLoginRequest) =>
    request<AuthResponse>('/auth/google', { method: 'POST', body: dto }),

  register: (dto: RegisterRequest) =>
    request<null>('/auth/register', { method: 'POST', body: dto }),

  verifyEmail: (dto: VerifyEmailRequest) =>
    request<null>('/auth/verify-email', { method: 'POST', body: dto }),

  /** Cierra la sesión en el backend: anula el token de renovación de este teléfono. */
  logout: (refreshToken?: string | null) =>
    request<null>('/auth/logout', { method: 'POST', body: refreshToken ? { refreshToken } : {} }),

  /** Reenvía el código de verificación (el backend aplica un cooldown de 30 s). */
  resendVerification: (email: string) =>
    request<null>('/auth/resend-verification', { method: 'POST', body: { email } }),

  forgotPassword: (dto: ForgotPasswordRequest) =>
    request<null>('/auth/forgot-password', { method: 'POST', body: dto }),

  resetPassword: (dto: ResetPasswordRequest) =>
    request<null>('/auth/reset-password', { method: 'POST', body: dto }),

  changePassword: (dto: ChangePasswordRequest) =>
    request<null>('/auth/change-password', { method: 'POST', body: dto, auth: true }),
};
