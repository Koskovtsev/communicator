export const LTI_CLAIM_ROLES =
  'https://purl.imsglobal.org/spec/lti/claim/roles';
export const LTI_CLAIM_CONTEXT =
  'https://purl.imsglobal.org/spec/lti/claim/context';

/** client_id, який використовує fake-Moodle (/lti-dev) */
export const DEV_CLIENT_ID = 'dev-client';

export type LtiRole = 'mentor' | 'student';

/** Платформа (Moodle), якій ми довіряємо. */
export interface LtiPlatform {
  issuer: string;
  clientId: string;
  authUrl: string;
  jwksUrl: string;
}

/** Параметри, які Moodle надсилає на /lti/login. */
export interface LoginParams {
  login_hint?: string;
  lti_message_hint?: string;
  target_link_uri?: string;
}

/** Користувач, витягнутий з перевіреного id_token. */
export interface LtiUser {
  userId: string;
  name: string;
  role: LtiRole;
  room: string;
}

/**
 * Рядок, який поки що використовується як identity в LiveKit
 * і розпізнається фронтом (по слову "Ментор").
 */
export function displayIdentity(user: LtiUser): string {
  return `${user.name} (${user.role === 'mentor' ? 'Ментор' : 'Студент'})`;
}
