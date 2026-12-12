import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { env } from './env.js';

const ACCESS_TOKEN_EXPIRY = '15 minutes';
const REFRESH_TOKEN_EXPIRY = '30 days';
const STATEMENT_TOKEN_EXPIRY = '30 days';

const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const refreshSecret = new TextEncoder().encode(env.JWT_REFRESH_SECRET);
// Domain-separated secret so statement download tokens can never be accepted by
// verifyAccessToken/verifyRefreshToken and auth tokens cannot be used as statement tokens.
const statementSecret = new TextEncoder().encode(`${env.JWT_ACCESS_SECRET}:statement-download`);

export interface AccessTokenPayload extends JWTPayload {
  sub: string;
  role: 'admin' | 'tenant' | 'guardian';
}

export interface RefreshTokenPayload extends JWTPayload {
  sub: string;
  jti: string;
}

export interface StatementTokenPayload extends JWTPayload {
  sub: string;
  tenantId: string;
  purpose: 'statement_download';
}

export async function signAccessToken(
  payload: Omit<AccessTokenPayload, 'iat' | 'exp'>,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_EXPIRY)
    .sign(accessSecret);
}

export async function signRefreshToken(
  payload: Omit<RefreshTokenPayload, 'iat' | 'exp'>,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(REFRESH_TOKEN_EXPIRY)
    .sign(refreshSecret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, accessSecret, { algorithms: ['HS256'] });
  return payload as unknown as AccessTokenPayload;
}

export async function verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
  const { payload } = await jwtVerify(token, refreshSecret, { algorithms: ['HS256'] });
  return payload as unknown as RefreshTokenPayload;
}

export async function signStatementToken(
  tenantId: string,
  expiresIn: string | number = STATEMENT_TOKEN_EXPIRY,
): Promise<string> {
  return new SignJWT({ sub: tenantId, tenantId, purpose: 'statement_download' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(statementSecret);
}

export async function verifyStatementToken(token: string): Promise<StatementTokenPayload> {
  const { payload } = await jwtVerify(token, statementSecret, { algorithms: ['HS256'] });
  const typed = payload as unknown as Partial<StatementTokenPayload>;
  if (
    typed.purpose !== 'statement_download' ||
    typeof typed.tenantId !== 'string' ||
    typed.tenantId.length === 0 ||
    typed.sub !== typed.tenantId
  ) {
    throw new Error('Invalid statement token payload');
  }
  return typed as StatementTokenPayload;
}
