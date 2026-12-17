/* End-to-end tests for /api/social (search, coaching requests, leagues, store, orders, medals) */
const BASE = 'http://localhost:3000/api';
const stamp = Date.now();

async function req(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

let passed = 0;
let failed = 0;

function check(name, cond, extra) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  → ' + JSON.stringify(extra)}`);
  if (cond) passed++;
  else {
    failed++;
    process.exitCode = 1;
  }
}

(async () => {
  const c = await req('POST', '/auth/signup', null, {
    role: 'coach', first: 'سهراب', last: 'مربی', email: `sc_${stamp}@t.ir`, password: '123456', city: 'تهران', years: 7,
  });
  const a1 = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'نگین', last: 'ورزشکار', email: `sa1_${stamp}@t.ir`, password: '123456', city: 'شیراز',
  });
  const a2 = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'کیان', last: 'ورزشکار', email: `sa2_${stamp}@t.ir`, password: '123456',
  });
  const cTok = c.data.token;
  const a1Tok = a1.data.token;
  const a2Tok = a2.data.token;
  const coachId = c.data.user.id;
  const ath1Id = a1.data.user.id;

  // 1. Search & public profile & directory
  const srch = await req('GET', `/social/search?q=${encodeURIComponent('سهراب')}&role=coach`, a1Tok);
  check('search finds coach', srch.status === 200 && srch.data.users.some((u) => u.id === coachId), srch.data);

  const pub = await req('GET', `/social/users/${coachId}`, a1Tok);
  check('public profile masks email and shows coach data',
    pub.status === 200 && pub.data.user.id === coachId && pub.data.user.email.includes('***'), pub.data);

  const dir = await req('GET', '/social/coaches', a1Tok);
  check('coaches directory includes coach', dir.status === 200 && dir.data.coaches.some((x) => x.id === coachId), dir.data);

  // 2. Coaching request cancel + reject + accept lifecycle
  const req1 = await req('POST', '/social/requests', a1Tok, { coach_id: coachId });
  check('athlete requests coach → 201', req1.status === 201, req1.data);

  const wrongCancel = await req('POST', `/social/requests/${req1.data.id}/cancel`, a2Tok);
  check('other athlete cannot cancel request → 404', wrongCancel.status === 404, wrongCancel);

  const cancelOk = await req('POST', `/social/requests/${req1.data.id}/cancel`, a1Tok);
  check('owner cancels pending request → 200', cancelOk.status === 200, cancelOk);

  const req2 = await req('POST', '/social/requests', a1Tok, { coach_id: coachId });
  const rej = await req('POST', `/social/requests/${req2.data.id}/reject`, cTok);
  check('coach rejects request → 200', rej.status === 200, rej);

  const ack = await req('POST', `/social/requests/${req2.data.id}/ack`, a1Tok);
  check('athlete acknowledges notice → 200', ack.status === 200, ack);

  const req3 = await req('POST', '/social/requests', a1Tok, { coach_id: coachId });
  const acc = await req('POST', `/social/requests/${req3.data.id}/accept`, cTok);
  check('coach accepts request → 200', acc.status === 200, acc);

  const aState = await req('GET', '/social/requests', a1Tok);
  check('athlete sees my_coach after acceptance', aState.data.my_coach?.id === coachId, aState.data);

  // 3. Leagues include tagged athlete
  await req('PATCH', `/coach/athletes/${ath1Id}/category`, cTok, { category: 'حجم' });
  const lg = await req('GET', '/social/leagues', a1Tok);
  check('leagues returns category & athlete rank entry',
    lg.status === 200 && lg.data.my_category === 'حجم' && lg.data.leagues['حجم'].some((x) => x.id === ath1Id),
    lg.data);

  // 4. Storefront CRUD & server-verified order total
  const st = await req('GET', `/social/store/${coachId}`, a1Tok);
  check('store seeds default products', st.status === 200 && st.data.store.products.length >= 3, st.data);

  const added = await req('POST', '/social/store/products', cTok, { name: 'کراتین ۳۰۰ گرم', price: 750000 });
  check('coach adds store product → 201', added.status === 201 && added.data.product.price === 750000, added.data);
  const pid = added.data.product.id;

  // Tamper test: client sends price: 1, server MUST use DB price 750000 * 2 = 1500000
  const ord = await req('POST', '/social/orders', a1Tok, { items: [{ pid, price: 1, qty: 2 }] });
  check('order computes authoritative DB price (1,500,000)',
    ord.status === 201 && ord.data.total === 1500000 && /^\d{6}$/.test(ord.data.tracking_code), ord.data);

  const delP = await req('DELETE', `/social/store/products/${pid}`, cTok);
  check('coach deletes own product → 200', delP.status === 200, delP);

  // 5. Athlete medals CRUD + role check
  const coachMed = await req('PUT', '/social/medals', cTok, { medals: [{ t: 'تست', s: '' }] });
  check('coach cannot edit athlete medals → 403', coachMed.status === 403, coachMed);

  const putMed = await req('PUT', '/social/medals', a1Tok, { medals: [{ t: 'قهرمان استان', s: '۱۴۰۴' }] });
  check('athlete saves medals → 200', putMed.status === 200 && putMed.data.medals.length === 1, putMed.data);

  const rmCoach = await req('DELETE', '/social/my-coach', a1Tok);
  check('athlete unlinks coach → 200', rmCoach.status === 200, rmCoach);

  console.log(`\nSocial tests: ${passed} passed, ${failed} failed.`);
})().catch((e) => { console.error('TEST CRASH:', e); process.exit(1); });
