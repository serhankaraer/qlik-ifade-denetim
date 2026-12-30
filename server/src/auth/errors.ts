/** Giriş/yetki hataları: code arayüze iletilir */
export class AuthError extends Error {
  constructor(
    readonly code: 'LOGIN_FAILED' | 'LOGIN_LOCKED' | 'AD_UNAVAILABLE' | 'LOGIN_REQUIRED' | 'FORBIDDEN',
    message: string,
  ) {
    super(message);
  }
}
