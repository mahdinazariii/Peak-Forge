/* End-to-end Primary User Journey test (Presentation 2 core workflow + persistence) */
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
  // Step 1: Coach & Athlete register
  const c = await req('POST', '/auth/signup', null, {
    role: 'coach', first: 'پویا', last: 'مربی', email: `j_coach_${stamp}@t.ir`, password: '123456',
  });
  const a = await req('POST', '/auth/signup', null, {
    role: 'athlete', first: 'رها', last: 'ورزشکار', email: `j_ath_${stamp}@t.ir`, password: '123456', height: 168, weight: 62,
  });
  const cTok = c.data.token;
  let aTok = a.data.token;
  const athId = a.data.user.id;
  check('1. coach & athlete registered', c.status === 201 && a.status === 201);

  // Step 2: Coach builds workout & diet and assigns both to Athlete
  const prog = await req('POST', '/workouts/programs', cTok, { name: 'چربی‌سوزی ۴ هفته‌ای', weeks: 4 });
  const pid = prog.data.program.id;
  const ex1 = await req('POST', `/workouts/programs/${pid}/exercises`, cTok, { name: 'اسکوات', sets: '4x12', rest: '60s', day_index: 0 });
  const diet = await req('POST', '/diet/plans', cTok, { name: 'رژیم متعادل', weeks: 4 });
  const did = diet.data.plan.id;
  const m1 = await req('POST', `/diet/plans/${did}/meals`, cTok, { name: 'ناهار', time: '13:00', items: 'سینه مرغ + برنج', kcal: 550, alt: 'ماهی کبابی' });

  await req('POST', `/workouts/programs/${pid}/assign`, cTok, { athlete_id: athId });
  await req('POST', `/diet/plans/${did}/assign`, cTok, { athlete_id: athId });
  check('2. coach created & assigned workout + diet', prog.status === 201 && diet.status === 201);

  // Step 3: Athlete ticks exercise & meal, logs set weight/reps, weight & PR
  await req('POST', '/workouts/log', aTok, { exercise_id: ex1.data.exercise.id, done: true });
  await req('POST', '/workouts/sets', aTok, { exercise_id: ex1.data.exercise.id, sets: [{ weight: 60, reps: 12 }, { weight: 65, reps: 10 }] });
  await req('POST', '/diet/log', aTok, { meal_id: m1.data.meal.id, done: true });
  await req('POST', '/profile/weight', aTok, { weight: 61.5, body_fat: 19.2 });
  await req('POST', '/profile/records', aTok, { exercise_name: 'اسکوات', weight: 75, reps: 5 });

  // Anti-farm XP check: untick + retick must still award XP = 10 + 5 + 10 + 50 = 75
  await req('POST', '/workouts/log', aTok, { exercise_id: ex1.data.exercise.id, done: false });
  await req('POST', '/workouts/log', aTok, { exercise_id: ex1.data.exercise.id, done: true });
  const game = await req('GET', '/profile/game', aTok);
  check('3. athlete logged workout/sets/meal/weight/PR & anti-farm XP = 75',
    game.status === 200 && game.data.xp === 75, game.data);

  // Step 4: Logout and fresh re-login confirms database persistence
  await req('POST', '/auth/logout', aTok);
  const blocked = await req('GET', '/workouts/programs', aTok);
  check('4. logged-out token blocked on protected endpoint → 401', blocked.status === 401, blocked);

  const re = await req('POST', '/auth/login', null, { email: `j_ath_${stamp}@t.ir`, password: '123456' });
  aTok = re.data.token;
  const exLog = await req('GET', '/workouts/log', aTok);
  const sets = await req('GET', `/workouts/sets?exercise_id=${ex1.data.exercise.id}`, aTok);
  const analytics = await req('GET', '/profile/analytics', aTok);
  check('5. data persists across logout/login (logs, sets, analytics)',
    exLog.data.logs.some((l) => l.exercise_id === ex1.data.exercise.id && l.done === 1) &&
    sets.data.sets.length === 2 &&
    analytics.data.totals.total_done === 2,
    { exLog: exLog.data, sets: sets.data, totals: analytics.data.totals });

  // Step 5: Coach sees athlete progress on dashboard detail endpoint
  const detail = await req('GET', `/coach/athletes/${athId}/detail`, cTok);
  check('6. coach sees persisted athlete progress & records',
    detail.status === 200 && detail.data.adherence.exercise.done === 1 && detail.data.records[0].weight === 75,
    detail.data);

  console.log(`\nJourney test: ${passed} passed, ${failed} failed.`);
})().catch((e) => { console.error('TEST CRASH:', e); process.exit(1); });
