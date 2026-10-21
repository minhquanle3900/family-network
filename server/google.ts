import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

/**
 * Checks the ID token that Google Identity Services hands the app after sign-in: signed by
 * Google, issued for this app's client id, not expired.
 */
export const googleVerifier = (clientId: string) => {
  const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
  return async (credential: string): Promise<GoogleProfile> => {
    const { payload } = await jwtVerify(credential, keys, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
    });
    return {
      sub: String(payload.sub),
      email: typeof payload.email === 'string' ? payload.email : '',
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' ? payload.name : '',
    };
  };
};
