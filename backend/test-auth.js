/* End-to-end API tests for Authentication, Logout, Password Reset & Backend Authorization */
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
  // 1. Signup validation & duplicate checks
  const badRole = await req('POST', '/auth/signup', null, {
    role: 'admin', first: 'تست', last: 'تست', email: `badrole_${stamp}@t.ir`, password: '123456',
  });
  check('signup invalid role → 400', badRole.status === 400, badRole);

  const shortPw = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'تست', last: 'تست', email: `shortpw_${stamp}@t.ir`, password: '123',
  });
  check('signup short password → 400', shortPw.status === 400, shortPw);

  // 2. Valid signup (coachA, coachB, athA, athB)
  const coachA = await req('POST', '/auth/signup', null, {
    role: 'coach', first: 'مربی', last: 'الف', email: `ca_${stamp}@t.ir`, password: '123456', years: '۵', cert: 'مربیگری درجه ۱', medals: ['قهرمان کشور'],
  });
  const coachB = await req('POST', '/auth/signup', null, {
    role: 'coach', first: 'مربی', last: 'ب', email: `cb_${stamp}@t.ir`, password: '123456',
  });
  const athA = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'ورزشکار', last: 'الف', email: `aa_${stamp}@t.ir`, password: '123456', height: '۱۷۸', weight: '۷۴٫۵', medals: ['مدال برنز'],
  });
  const athB = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'ورزشکار', last: 'ب', email: `ab_${stamp}@t.ir`, password: '123456',
  });
  check('signup coachA + coachB + athA + athB',
    coachA.status === 201 && coachB.status === 201 && athA.status === 201 && athB.status === 201,
    { coachA: coachA.status, athA: athA.status });

  const dupEmail = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'تکراری', last: 'تست', email: `aa_${stamp}@t.ir`, password: '123456',
  });
  check('duplicate signup email → 409', dupEmail.status === 409, dupEmail);

  const cATok = coachA.data.token;
  const cBTok = coachB.data.token;
  let aATok = athA.data.token;
  const aBTok = athB.data.token;

  // 3. Unauthenticated & bad token checks
  const noTok = await req('GET', '/auth/me', null);
  check('GET /auth/me without token → 401', noTok.status === 401, noTok);

  const badTok = await req('GET', '/auth/me', 'invalid.jwt.token');
  check('GET /auth/me with forged token → 401', badTok.status === 401, badTok);

  const badLogin = await req('POST', '/auth/login', null, { email: `aa_${stamp}@t.ir`, password: 'wrong' });
  check('login wrong password → 401', badLogin.status === 401, badLogin);

  const meOk = await req('GET', '/auth/me', aATok);
  check('GET /auth/me returns signed-in identity & profile',
    meOk.status === 200 && meOk.data.user.email === `aa_${stamp}@t.ir` && meOk.data.profile.weight === 74.5,
    meOk.data);

  // 4. Real server-side Logout invalidates JWT
  const outRes = await req('POST', '/auth/logout', aATok);
  check('POST /auth/logout → 200', outRes.status === 200, outRes);

  const afterLogout = await req('GET', '/auth/me', aATok);
  check('revoked token rejected after logout → 401', afterLogout.status === 401, afterLogout);

  // Re-login issues a fresh working token
  const reLogin = await req('POST', '/auth/login', null, { email: `aa_${stamp}@t.ir`, password: '123456' });
  check('re-login succeeds after logout', reLogin.status === 200 && !!reLogin.data.token, reLogin);
  aATok = reLogin.data.token;

  // 5. Forgot & Reset password flow
  const fg = await req('POST', '/auth/forgot', null, { email: `aa_${stamp}@t.ir` });
  check('forgot returns 6-digit code', fg.status === 200 && /^\d{6}$/.test(fg.data.reset_code || ''), fg);

  const wrongCode = await req('POST', '/auth/reset', null, {
    email: `aa_${stamp}@t.ir`, code: '000000', new_password: 'newpass123',
  });
  check('reset with wrong code → 400', wrongCode.status === 400, wrongCode);

  const rst = await req('POST', '/auth/reset', null, {
    email: `aa_${stamp}@t.ir`, code: fg.data.reset_code, new_password: 'newpass123',
  });
  check('reset password succeeds', rst.status === 200, rst);

  const loginNewPw = await req('POST', '/auth/login', null, { email: `aa_${stamp}@t.ir`, password: 'newpass123' });
  check('login with new password succeeds', loginNewPw.status === 200 && !!loginNewPw.data.token, loginNewPw);
  aATok = loginNewPw.data.token;

  // 6. Role-based access control (Athlete vs Coach)
  const athCreatesProg = await req('POST', '/workouts/programs', aATok, { name: 'غیرمجاز', weeks: 2 });
  check('athlete cannot create program → 403', athCreatesProg.status === 403, athCreatesProg);

  const coachLogsWeight = await req('POST', '/profile/weight', cATok, { weight: 80 });
  check('coach cannot log athlete weight → 403', coachLogsWeight.status === 403, coachLogsWeight);

  // 7. Object ownership & isolation across coaches and athletes
  const prog = await req('POST', '/workouts/programs', cATok, { name: 'برنامه مربی الف', weeks: 4 });
  const pid = prog.data.program.id;
  const ex = await req('POST', `/workouts/programs/${pid}/exercises`, cATok, { name: 'پرس سینه', sets: '4x8', day_index: 0 });
  const exId = ex.data.exercise.id;
  await req('POST', `/workouts/programs/${pid}/assign`, cATok, { athlete_id: athA.data.user.id });

  const diet = await req('POST', '/diet/plans', cATok, { name: 'رژیم مربی الف', weeks: 4 });
  const did = diet.data.plan.id;
  const meal = await req('POST', `/diet/plans/${did}/meals`, cATok, { name: 'صبحانه', kcal: 450 });
  const mealId = meal.data.meal.id;
  await req('POST', `/diet/plans/${did}/assign`, cATok, { athlete_id: athA.data.user.id });

  // Coach B cannot inspect, mutate, assign, or delete Coach A's programs/diets
  check('coachB cannot read coachA exercises → 403', (await req('GET', `/workouts/programs/${pid}/exercises`, cBTok)).status === 403);
  check('coachB cannot add exercise to coachA program → 404',
    (await req('POST', `/workouts/programs/${pid}/exercises`, cBTok, { name: 'هک' })).status === 404);
  check('coachB cannot delete coachA program → 404', (await req('DELETE', `/workouts/programs/${pid}`, cBTok)).status === 404);
  check('coachB cannot read coachA diet meals → 403', (await req('GET', `/diet/plans/${did}/meals`, cBTok)).status === 403);
  check('coachB cannot add meal to coachA diet → 404',
    (await req('POST', `/diet/plans/${did}/meals`, cBTok, { name: 'شام' })).status === 404);

  // Athlete B (not assigned) cannot read or log Athlete A's program/diet
  check('unassigned athleteB cannot read athA exercises → 403',
    (await req('GET', `/workouts/programs/${pid}/exercises`, aBTok)).status === 403);
  check('unassigned athleteB cannot log athA exercise → 403',
    (await req('POST', '/workouts/log', aBTok, { exercise_id: exId, done: true })).status === 403);
  check('unassigned athleteB cannot log sets on athA exercise → 403',
    (await req('POST', '/workouts/sets', aBTok, { exercise_id: exId, sets: [{ weight: 50, reps: 8 }] })).status === 403);
  check('unassigned athleteB cannot read athA diet meals → 403',
    (await req('GET', `/diet/plans/${did}/meals`, aBTok)).status === 403);
  check('unassigned athleteB cannot log athA meal → 403',
    (await req('POST', '/diet/log', aBTok, { meal_id: mealId, done: true })).status === 403);

  // Assigned Athlete A CAN read & log
  check('assigned athleteA reads own exercises → 200',
    (await req('GET', `/workouts/programs/${pid}/exercises`, aATok)).status === 200);
  check('assigned athleteA logs own exercise → 200',
    (await req('POST', '/workouts/log', aATok, { exercise_id: exId, done: true })).status === 200);

  // 8. Upgrading coach tier unlocks capacity immediately (even with existing token)
  for (let i = 1; i <= 4; i++) {
    const u = await req('POST', '/auth/signup', null, {
      role: 'athlete', first: `شاگرد${i}`, last: 'تست', email: `up_a${i}_${stamp}@t.ir`, password: '123456',
    });
    await req('POST', '/coach/athletes', cATok, { email: u.data.user.email });
  }
  const extraAth = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'ششم', last: 'تست', email: `up_a6_${stamp}@t.ir`, password: '123456',
  });
  const blockedCap = await req('POST', '/coach/athletes', cATok, { email: extraAth.data.user.email });
  check('free coachA blocked at 6th athlete → 403', blockedCap.status === 403, blockedCap);

  const upg = await req('POST', '/profile/upgrade', cATok);
  check('upgrade returns user=premium and fresh token',
    upg.status === 200 && upg.data.user.tier === 'premium' && !!upg.data.token, upg.data);

  // Live DB lookup means even the pre-upgrade token sees the new premium tier!
  const allowedAfterUpgrade = await req('POST', '/coach/athletes', cATok, { email: extraAth.data.user.email });
  check('6th athlete allowed immediately after upgrade → 201', allowedAfterUpgrade.status === 201, allowedAfterUpgrade);

  console.log(`\nAuth tests: ${passed} passed, ${failed} failed.`);
})().catch((e) => { console.error('TEST CRASH:', e); process.exit(1); });
