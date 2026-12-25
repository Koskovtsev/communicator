import { HttpException, HttpStatus } from '@nestjs/common';
import { promises as fs } from 'fs';
import * as path from 'path';
import { displayIdentity, type LtiUser } from './lti.types.js';

/** JSON, безпечний для вставки всередину <script> (захист від </script>). */
const safeJson = (value: unknown): string =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

/** Віддає public/index.html, підставивши дані користувача і токен сесії. */
export async function renderLobbyPage(
  user: LtiUser,
  sessionToken: string,
): Promise<string> {
  let html: string;
  try {
    html = await fs.readFile(
      path.join(process.cwd(), 'public', 'lobby.html'),
      'utf8',
    );
  } catch {
    throw new HttpException(
      'Failed to load interface',
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  const script = `<script>
  window.__LTI_SESSION__ = ${safeJson(sessionToken)};
  window.addEventListener('DOMContentLoaded', () => {
    const u = document.getElementById('username');
    const r = document.getElementById('room-name');
    if (u) u.value = ${safeJson(displayIdentity(user))};
    if (r) r.value = ${safeJson(user.room)};
  });
</script>`;

  // replacer-функція: інакше "$&" в імені користувача ламає підстановку
  return html.replace('</body>', () => `${script}\n</body>`);
}
