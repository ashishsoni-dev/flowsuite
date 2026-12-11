import jwt, { SignOptions } from 'jsonwebtoken';

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'MEMBER';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  organizationId: string;
  role: WorkspaceRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  organizationId: string;
  tokenId: string;
  type: 'refresh';
}

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'flowsuite-dev-access-secret-change-me';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'flowsuite-dev-refresh-secret-change-me';

export function signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
  const options: SignOptions = { expiresIn: '15m' };
  return jwt.sign({ ...payload, type: 'access' }, ACCESS_SECRET, options);
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, 'type'>): string {
  const options: SignOptions = { expiresIn: '7d' };
  return jwt.sign({ ...payload, type: 'refresh' }, REFRESH_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, ACCESS_SECRET) as AccessTokenPayload;
  if (decoded.type !== 'access' || !decoded.sub || !decoded.organizationId) {
    throw new Error('Invalid access token payload');
  }
  return decoded;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, REFRESH_SECRET) as RefreshTokenPayload;
  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.organizationId || !decoded.tokenId) {
    throw new Error('Invalid refresh token payload');
  }
  return decoded;
}
