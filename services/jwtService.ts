import { SignJWT, jwtVerify } from 'jose';
import { User } from '../types';

// Secret key for JWT signing (in production, this should be stored securely)
// For browser-based apps, we'll use a simple secret stored in localStorage
const getSecretKey = (): Uint8Array => {
  // Generate or retrieve a secret key
  let secret = localStorage.getItem('jwt_secret');
  if (!secret) {
    // Generate a random secret (32 bytes)
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    secret = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('jwt_secret', secret);
  }
  // Convert hex string to Uint8Array
  return new Uint8Array(secret.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
};

export interface JWTPayload {
  userId: string;
  email: string;
  name: string;
  role: string;
  assignedSubject?: string;
  iat: number;
  exp: number;
}

/**
 * Generate a JWT token for a user
 */
export const generateToken = async (user: User): Promise<string> => {
  const secretKey = getSecretKey();
  const userId = user.email || user.name; // Use email as user ID, fallback to name

  const payload: Omit<JWTPayload, 'iat' | 'exp'> = {
    userId,
    email: user.email,
    name: user.name,
    role: user.role,
    assignedSubject: user.assignedSubject,
  };

  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d') // Token expires in 7 days
    .sign(secretKey);

  return token;
};

/**
 * Verify and decode a JWT token
 */
export const verifyToken = async (token: string): Promise<JWTPayload | null> => {
  try {
    const secretKey = getSecretKey();
    const { payload } = await jwtVerify(token, secretKey);
    return payload as JWTPayload;
  } catch (error) {
    console.error('JWT verification failed:', error);
    return null;
  }
};

/**
 * Get the current user from stored JWT token
 */
export const getCurrentUserFromToken = async (): Promise<User | null> => {
  const token = localStorage.getItem('auth_token');
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload) return null;

  return {
    name: payload.name,
    email: payload.email,
    role: payload.role as any,
    assignedSubject: payload.assignedSubject as any,
  };
};

