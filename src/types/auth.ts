export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt?: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthSession {
  user: AuthUser;
  token: string;
}

export interface AuthApiResponse {
  success: true;
  message: string;
  data: AuthSession;
}
