const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const tok = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const words = t => (t.trim().match(/\S+/g) || []).length;
const GRACE = 20000, MAXLEN = 60000;

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname.split('/').filter(Boolean);
    try {
      if (p[0] === 'e' && p[1]) return env.ASSETS.fetch(new Request(u.origin + '/student'));
      if (p[0] === 'teacher') return env.ASSETS.fetch(new Request(u.origin + '/teacher'));
      if (p[0] !== 'api') return env.ASSETS.fetch(req);
      return p[1] === 'admin' ? await admin(req, env, p, u) : await student(req, env, p);
    } catch (e) { return J({ error: 'server' }, 500); }
  }
};

async function student(req, env, p) {
  const now = Date.now(), act = p[1], t = p[2] || '';
  const s = await env.DB.prepare('SELECT s.*, e.title, e.opens_at, e.closes_at, e.accents FROM students s JOIN exams e ON e.id = s.exam_id WHERE s.token = ?').bind(t).first();
  if (!s) return J({ error: 'not found' }, 404);
  if (act === 'exam' && req.method === 'GET')
    return J({ now, name: s.name, title: s.title, opens: s.opens_at, closes: s.closes_at, accents: s.accents, status: s.status, content: now < s.opens_at ? '' : s.content, updated: s.updated_at });
  if (req.method !== 'POST' || (act !== 'save' && act !== 'submit')) return J({ error: 'bad request' }, 400);
  if (now < s.opens_at) return J({ error: 'not open' }, 403);
  if (s.status === 'submitted' || now > Math.max(s.closes_at + GRACE, s.until)) return J({ error: 'closed' }, 403);
  const b = await req.json(), c = String(b.content || '').slice(0, MAXLEN), sub = act === 'submit';
  await env.DB.batch([
    env.DB.prepare('UPDATE students SET content=?, words=?, pastes=MAX(pastes,?), blurs=MAX(blurs,?), status=?, updated_at=? WHERE id=?')
      .bind(c, words(c), b.pastes | 0, b.blurs | 0, sub ? 'submitted' : 'writing', now, s.id),
    env.DB.prepare('INSERT INTO saves(student_id, ts, content) VALUES(?,?,?)').bind(s.id, now, c)
  ]);
  return J({ ok: true, now, status: sub ? 'submitted' : 'writing' });
}

async function admin(req, env, p, u) {
  if (!env.ADMIN_KEY || req.headers.get('x-admin-key') !== env.ADMIN_KEY) return J({ error: 'unauthorised' }, 401);
  const a = p[2], q = u.searchParams.get('exam'), DB = env.DB, post = req.method === 'POST';
  if (a === 'exams' && !post) return J((await DB.prepare('SELECT * FROM exams ORDER BY id DESC').all()).results);
  if (a === 'exams') {
    const b = await req.json();
    const r = await DB.prepare('INSERT INTO exams(title, opens_at, closes_at, accents) VALUES(?,?,?,?)').bind(b.title, b.opens | 0, b.closes | 0, b.accents || '').run();
    return J({ id: r.meta.last_row_id });
  }
  if (a === 'students' && post) {
    const b = await req.json(), out = [];
    for (const n of b.names) { const t = tok(); await DB.prepare('INSERT INTO students(exam_id, name, token) VALUES(?,?,?)').bind(b.exam, n, t).run(); out.push({ name: n, token: t }); }
    return J(out);
  }
  if (a === 'students') return J((await DB.prepare('SELECT id, name, token, status, words, pastes, blurs, updated_at FROM students WHERE exam_id=? ORDER BY name').bind(q).all()).results);
  if (a === 'scripts') return J((await DB.prepare('SELECT name, content, words, pastes, blurs, status, updated_at FROM students WHERE exam_id=? ORDER BY name').bind(q).all()).results);
  if (a === 'reopen' && post) { await DB.prepare('UPDATE students SET status=?, until=? WHERE id=?').bind('writing', Date.now() + 15 * 60000, p[3]).run(); return J({ ok: true }); }
  return J({ error: 'not found' }, 404);
}
