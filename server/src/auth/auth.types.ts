export interface AuthUser {
  id: string;
  firebaseUid: string;
  email: string;
}

declare module 'express' {
  interface Request {
    user?: AuthUser;
  }
}
