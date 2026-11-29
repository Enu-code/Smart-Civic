import { authenticate, registerCitizen, type AuthUser } from '../api';

/** Keep authentication behind this adapter; the backend is authoritative. */
export async function loginUser(identifier: string, password: string): Promise<AuthUser> {
  return authenticate(identifier, password);
}

export async function registerUser(input: {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  password: string;
}): Promise<void> {
  await registerCitizen(input);
}
