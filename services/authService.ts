/**
 * Authentication service for communicating with backend API
 */

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export interface SignupData {
  name: string;
  email: string;
  password: string;
  phoneNumber?: string;
  role: string;
  assignedSubject?: string;
}

export interface LoginData {
  name?: string;
  email?: string;
  password: string;
  role: string;
  assignedSubject?: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: {
    name: string;
    email: string;
    role: string;
    assignedSubject?: string;
    phoneNumber?: string;
  };
  error?: string;
}

/**
 * Sign up a new user
 */
export const signup = async (data: SignupData): Promise<AuthResponse> => {
  try {
    const response = await fetch(`${API_URL}/api/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    const result = await response.json();
    return result;
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Network error during signup',
    };
  }
};

/**
 * Login an existing user
 */
export const login = async (data: LoginData): Promise<AuthResponse> => {
  try {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    const result = await response.json();
    return result;
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Network error during login',
    };
  }
};

/**
 * Verify JWT token with backend
 */
export const verifyToken = async (token: string): Promise<AuthResponse> => {
  try {
    const response = await fetch(`${API_URL}/api/auth/verify`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    const result = await response.json();
    return result;
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Network error during token verification',
    };
  }
};

/**
 * Get stored token from localStorage
 */
export const getStoredToken = (): string | null => {
  return localStorage.getItem('auth_token');
};

/**
 * Store token in localStorage
 */
export const storeToken = (token: string): void => {
  localStorage.setItem('auth_token', token);
};

/**
 * Remove token from localStorage
 */
export const removeToken = (): void => {
  localStorage.removeItem('auth_token');
};

