export const esc = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** HTML, який автоматично відправляє POST-форму (як це робить Moodle). */
export const autoPostForm = (
  action: string,
  fields: Record<string, string>,
): string =>
  '<!DOCTYPE html><html><body onload="document.forms[0].submit()">' +
  '<form method="POST" action="' +
  esc(action) +
  '">' +
  Object.entries(fields)
    .map(
      ([k, v]) =>
        '<input type="hidden" name="' + esc(k) + '" value="' + esc(v) + '">',
    )
    .join('') +
  '<noscript><button>Continue</button></noscript></form></body></html>';

/** Сторінка-пульт: імітує кнопку "Відкрити інструмент" у Moodle. */
export function renderDevPage(issuer: string, origin: string): string {
  return `<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fake Moodle (dev)</title>
<style>
  body{font-family:system-ui,sans-serif;background:#12161c;color:#e2e8f0;display:flex;justify-content:center;padding:40px 16px}
  .card{background:#1a222d;border:1px solid #334155;border-radius:20px;padding:28px;max-width:440px;width:100%}
  h1{font-size:18px;margin:0 0 4px}
  p{font-size:12px;color:#94a3b8;margin:0 0 20px}
  label{display:block;font-size:12px;margin:12px 0 4px;color:#94a3b8}
  input[type=text]{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:12px;border:1px solid #334155;background:#0f141a;color:#e2e8f0}
  .row{display:flex;gap:10px;margin-top:20px}
  button{flex:1;padding:12px;border:0;border-radius:12px;font-weight:600;color:#fff;cursor:pointer}
  .mentor{background:#f37021}.student{background:#2563eb}
  small{display:block;margin-top:16px;color:#64748b;font-size:11px}
</style>
</head>
<body>
<div class="card">
  <h1>Fake Moodle (тільки для розробки)</h1>
  <p>Надсилає на /lti/login такий самий запит, як справжній Moodle. Кожен клік відкриває нову вкладку.</p>

  <form id="f" method="POST" action="/lti/login" target="_blank">
    <input type="hidden" name="iss" value="${esc(issuer)}">
    <input type="hidden" name="client_id" value="dev-client">
    <input type="hidden" name="target_link_uri" value="${esc(origin)}/lti/launch">
    <input type="hidden" name="lti_message_hint" value="dev">
    <input type="hidden" name="login_hint" id="hint">

    <label for="name">Ім'я (порожнє = згенерувати випадкове)</label>
    <input type="text" id="name" placeholder="напр. Іван Петренко">
    <label for="room">Кімната (курс)</label>
    <input type="text" id="room" value="room-1">

    <div class="row">
      <button type="button" class="mentor" onclick="launch('mentor')">Згенерувати ментора</button>
      <button type="button" class="student" onclick="launch('student')">Згенерувати студента</button>
    </div>
  </form>
  <small>Порада: cookie спільні для всієї браузерної сесії, а токен учасника живе у вкладці, тож можна відкрити ментора і кількох студентів у різних вкладках.</small>
</div>
<script>
  function b64url(s) {
    var bytes = new TextEncoder().encode(s), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  }
  function launch(role) {
    var rnd = Math.floor(1000 + Math.random() * 9000);
    var label = role === 'mentor' ? 'Dev Mentor' : 'Dev Student';
    var name = document.getElementById('name').value.trim() || (label + ' ' + rnd);
    var room = document.getElementById('room').value.trim() || 'room-1';
    var sub = 'dev-' + role + '-' + name.toLowerCase().replace(/[^a-z0-9а-яіїєґ]+/gi, '-');
    document.getElementById('hint').value = b64url(JSON.stringify({ sub: sub, name: name, role: role, room: room }));
    document.getElementById('f').submit();
  }
</script>
</body>
</html>`;
}
