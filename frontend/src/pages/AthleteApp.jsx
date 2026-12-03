import { useEffect, useState } from "react";
import { apiFetch, DAY_NAMES, DAY_SHORT, fa, msgTime } from "../api";
import SearchBox from "../components/SearchBox";

const todayIdx = (new Date().getDay() + 1) % 7;

export default function AthleteApp({
  user,
  onUserUpdated,
  onLogout,
  onOpenPremium,
  onPushSheet,
  notify,
  cartCount,
  requestVersion,
  onRequestsChanged,
  selectedExerciseDay,
  setSelectedExerciseDay,
  pendingChatPeer,
  clearPendingChatPeer,
}) {
  const [view, setView] = useState("exercise");
  const [chatPeerToOpen, setChatPeerToOpen] = useState(null);
  const isPremium = user?.tier === "premium";

  useEffect(() => {
    if (pendingChatPeer) {
      setChatPeerToOpen(pendingChatPeer);
      setView("chat");
      clearPendingChatPeer();
    }
  }, [pendingChatPeer]);

  const navItems = [
    { key: "chat", label: "چت", icon: "/icons/comments (1).png", activeIcon: "/icons/comments (1).svg" },
    { key: "exercise", label: "تمرین", icon: "/icons/dumbbell-ray.png", activeIcon: "/icons/dumbbell-ray.svg" },
    { key: "diet", label: "تغذیه", icon: "/icons/hamburger-soda.png", activeIcon: "/icons/hamburger-soda.svg" },
    { key: "profile", label: "پروفایل", icon: "/icons/user.png", activeIcon: "/icons/user.svg" },
  ];

  function openChatWithCoach(peerId) {
    setChatPeerToOpen(peerId);
    setView("chat");
  }

  return (
    <>
      {view === "exercise" && (
        <ExerciseTab
          isPremium={isPremium}
          selected={selectedExerciseDay}
          setSelected={setSelectedExerciseDay}
          onOpenPremium={onOpenPremium}
          onPushSheet={onPushSheet}
          onStartChat={openChatWithCoach}
          notify={notify}
          requestVersion={requestVersion}
        />
      )}
      {view === "diet" && (
        <DietTab
          isPremium={isPremium}
          onOpenPremium={onOpenPremium}
          onPushSheet={onPushSheet}
          onStartChat={openChatWithCoach}
          requestVersion={requestVersion}
        />
      )}
      {view === "chat" && (
        <AthleteChatTab
          isPremium={isPremium}
          onOpenPremium={onOpenPremium}
          onPushSheet={onPushSheet}
          openPeerId={chatPeerToOpen}
          clearOpenPeer={() => setChatPeerToOpen(null)}
          notify={notify}
          requestVersion={requestVersion}
        />
      )}
      {view === "profile" && (
        <AthleteProfileTab
          user={user}
          isPremium={isPremium}
          onUserUpdated={onUserUpdated}
          onLogout={onLogout}
          onOpenPremium={onOpenPremium}
          onPushSheet={onPushSheet}
          onStartChat={openChatWithCoach}
          onRequestsChanged={onRequestsChanged}
          requestVersion={requestVersion}
          cartCount={cartCount}
          notify={notify}
        />
      )}

      <div className="footer">
        {navItems.map((it) => {
          const active = view === it.key;
          return (
            <button
              key={it.key}
              type="button"
              className={active ? "selected" : "icon"}
              aria-label={it.label}
              onClick={() => setView(it.key)}
            >
              <img src={active ? it.activeIcon : it.icon} alt={it.label} />
            </button>
          );
        })}
      </div>
    </>
  );
}

// ── Exercise Tab ──────────────────────────────────────────────────────────────

function ExerciseTab({
  isPremium,
  selected,
  setSelected,
  onOpenPremium,
  onPushSheet,
  onStartChat,
  notify,
  requestVersion,
}) {
  const [program, setProgram] = useState(null);
  const [days, setDays] = useState([]);
  const [logs, setLogs] = useState({});
  const [myCoach, setMyCoach] = useState(null);
  const [loaded, setLoaded] = useState(false);

  // Per-set modal
  const [setsEx, setSetsEx] = useState(null);
  const [setsRows, setSetsRows] = useState([{ weight: "", reps: "" }]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [progRes, reqRes] = await Promise.all([
        apiFetch("/workouts/programs"),
        apiFetch("/social/requests"),
      ]);
      if (!alive) return;
      if (reqRes && reqRes.ok) setMyCoach(reqRes.data.my_coach || null);

      const list = progRes && progRes.ok ? progRes.data.programs || [] : [];
      if (!list.length) {
        setProgram(null);
        setDays([]);
        setLoaded(true);
        return;
      }

      const p = list[0];
      setProgram(p);
      const [exRes, logRes] = await Promise.all([
        apiFetch(`/workouts/programs/${p.id}/exercises`),
        apiFetch("/workouts/log"),
      ]);
      if (!alive) return;

      const exercises = exRes?.data?.exercises || [];
      const map = {};
      exercises.forEach((e) => {
        const idx = e.day_index ?? 0;
        if (!map[idx]) {
          map[idx] = {
            day_index: idx,
            day_name: e.day_name || DAY_NAMES[idx] || `روز ${idx + 1}`,
            focus: e.focus || "",
            rest: false,
            list: [],
          };
        }
        map[idx].list.push(e);
      });
      const built = [];
      for (let i = 0; i < 7; i++) {
        built.push(
          map[i] || {
            day_index: i,
            day_name: DAY_NAMES[i],
            focus: "استراحت",
            rest: true,
            list: [],
          }
        );
      }
      setDays(built);

      const logMap = {};
      if (logRes && logRes.ok) {
        (logRes.data.logs || []).forEach((l) => {
          logMap[l.exercise_id] = !!l.done;
        });
      }
      setLogs(logMap);
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, [requestVersion]);

  const pctOf = (d) =>
    d?.list?.length ? (d.list.filter((e) => logs[e.id]).length / d.list.length) * 100 : 0;

  async function toggleExercise(ex) {
    const nextDone = !logs[ex.id];
    setLogs((prev) => ({ ...prev, [ex.id]: nextDone }));
    const res = await apiFetch("/workouts/log", {
      method: "POST",
      body: JSON.stringify({ exercise_id: ex.id, done: nextDone }),
    });
    if (!res || !res.ok) {
      setLogs((prev) => ({ ...prev, [ex.id]: !nextDone }));
      notify(res?.data?.error || "خطا در ثبت تمرین");
    }
  }

  async function openSets(ex) {
    if (!isPremium) {
      onOpenPremium("ثبت جزئیات تمرین (وزن، تکرار، رکورد)");
      return;
    }
    setSetsEx(ex);
    const res = await apiFetch(`/workouts/sets?exercise_id=${ex.id}`);
    const saved = res && res.ok ? res.data.sets : [];
    setSetsRows(
      saved.length
        ? saved.map((s) => ({ weight: s.weight ?? "", reps: s.reps ?? "" }))
        : [{ weight: "", reps: "" }]
    );
  }

  async function saveSets() {
    if (!setsEx) return;
    const res = await apiFetch("/workouts/sets", {
      method: "POST",
      body: JSON.stringify({ exercise_id: setsEx.id, sets: setsRows }),
    });
    if (!res || !res.ok) {
      notify(res?.data?.error || "خطا در ثبت ست‌ها");
      return;
    }
    if (!logs[setsEx.id]) {
      setLogs((prev) => ({ ...prev, [setsEx.id]: true }));
      await apiFetch("/workouts/log", {
        method: "POST",
        body: JSON.stringify({ exercise_id: setsEx.id, done: true }),
      });
    }
    setSetsEx(null);
    notify("ست‌ها ثبت شدند");
  }

  if (!loaded) {
    return (
      <main className="page">
        <p className="empty">در حال بارگذاری برنامه‌ی تمرینی…</p>
      </main>
    );
  }

  if (!program) {
    return (
      <main className="page">
        <h1 className="title">برنامه‌ی تمرینی</h1>
        <section className="nocoach-box">
          <strong>{myCoach ? "مربی شما هنوز برنامه‌ای ثبت نکرده است" : "بدون مربی برنامه‌ای ندارید"}</strong>
          <p className="sx-note">
            {myCoach
              ? `${myCoach.name} به‌زودی برنامه‌ی تمرین و تغذیه‌ی شما را ثبت می‌کند. می‌توانید به او پیام بدهید.`
              : "برنامه‌ی تمرین و تغذیه را مربی شما ثبت می‌کند. برای دریافت برنامه یک مربی انتخاب کنید."}
          </p>
          <button
            type="button"
            className="sx-btn primary"
            onClick={() =>
              myCoach
                ? onStartChat(myCoach.id)
                : onPushSheet({ key: "chooseCoach", title: "انتخاب مربی" })
            }
          >
            {myCoach ? "ارسال پیام به مربی" : "انتخاب مربی"}
          </button>
        </section>
      </main>
    );
  }

  const day = days[selected] || days[0];
  const doneCount = day ? day.list.filter((e) => logs[e.id]).length : 0;
  const pct = day ? pctOf(day) : 0;
  const C = 2 * Math.PI * 52;

  const perWeek = days.filter((d) => !d.rest).length || 1;
  const totalWeeks = program.weeks || 1;
  let curWeek = 1;
  if (program.assigned_at) {
    const assigned = new Date(String(program.assigned_at).replace(" ", "T") + "Z");
    const daysIn = Math.max(0, Math.floor((Date.now() - assigned.getTime()) / 86400000));
    curWeek = Math.min(totalWeeks, Math.floor(daysIn / 7) + 1);
  }
  const thisWeek = days.filter((x) => !x.rest).reduce((s, x) => s + pctOf(x) / 100, 0);
  const totalPct = Math.min(100, (((curWeek - 1) * perWeek + thisWeek) / (totalWeeks * perWeek)) * 100);

  return (
    <main className="page">
      <h1 className="title">برنامه‌ی تمرینی</h1>

      <section className="card">
        <div className="row-head">
          <h2>این هفته</h2>
          <span className="muted">برای دیدن برنامه، روی روز بزنید</span>
        </div>
        <div className="week">
          {days.map((d, i) => (
            <button
              key={i}
              type="button"
              className={
                "day" +
                (i === selected ? " selected-day" : "") +
                (i === todayIdx ? " today" : "") +
                (d.rest ? " is-rest" : "")
              }
              onClick={() => setSelected(i)}
            >
              <div className="col">
                <i style={{ height: d.rest ? "4%" : Math.max(pctOf(d), 4) + "%" }} />
              </div>
              <span>{DAY_SHORT[i]}</span>
            </button>
          ))}
        </div>
      </section>

      <button
        type="button"
        className="plan-btn"
        onClick={() =>
          onPushSheet({
            key: "fullExercise",
            title: "برنامه‌ی کامل تمرین",
            days,
            logs,
            program,
            todayIdx,
          })
        }
      >
        <img className="sx-ic" src="/icons/calendar.svg" alt="" />
        <span>مشاهده‌ی کل برنامه‌ی تمرینی</span>
      </button>

      {day && (
        <section className="card day-card">
          <div className="ring-wrap">
            <svg className="ring" viewBox="0 0 120 120" aria-hidden="true">
              <circle className="ring-bg" cx="60" cy="60" r="52" />
              <circle
                className="ring-fill"
                cx="60"
                cy="60"
                r="52"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - (day.rest ? 0 : pct) / 100)}
              />
            </svg>
            <div className="ring-text">
              <strong>{day.rest ? "—" : fa(Math.round(pct)) + "٪"}</strong>
              <span>انجام‌شده</span>
            </div>
          </div>
          <div className="day-info">
            <h2>{(day.day_name || DAY_NAMES[selected]) + (selected === todayIdx ? " (امروز)" : "")}</h2>
            <p className="muted">{day.focus || ""}</p>
            <p className="count">{day.rest ? "روز استراحت" : `${fa(doneCount)} از ${fa(day.list.length)} حرکت`}</p>
          </div>
        </section>
      )}

      {day?.rest ? (
        <section className="card rest">
          <h2>روز استراحت 🛌</h2>
          <p className="muted">امروز تمرینی نداری — ریکاوری هم بخشی از برنامه است.</p>
        </section>
      ) : (
        <div className="list">
          <section className="card">
            <div className="row-head">
              <h3>باقی‌مانده <span className="badge">{fa(day.list.length - doneCount)}</span></h3>
            </div>
            <div className="list">
              {!day.list.filter((e) => !logs[e.id]).length && (
                <p className="empty">همه‌ی حرکت‌ها انجام شد. دمت گرم! 💪</p>
              )}
              {day.list
                .filter((e) => !logs[e.id])
                .map((e) => (
                  <ExerciseRow key={e.id} e={e} done={false} isPremium={isPremium} onToggle={() => toggleExercise(e)} onSets={() => openSets(e)} />
                ))}
            </div>
          </section>

          <section className="card">
            <div className="row-head">
              <h3>انجام‌شده <span className="badge">{fa(doneCount)}</span></h3>
            </div>
            <div className="list">
              {!day.list.filter((e) => logs[e.id]).length && (
                <p className="empty">هنوز حرکتی انجام نشده. با اولین حرکت شروع کنید.</p>
              )}
              {day.list
                .filter((e) => logs[e.id])
                .map((e) => (
                  <ExerciseRow key={e.id} e={e} done={true} isPremium={isPremium} onToggle={() => toggleExercise(e)} onSets={() => openSets(e)} />
                ))}
            </div>
          </section>
        </div>
      )}

      <section className="card">
        <div className="row-head">
          <h2>کل دوره‌ی تمرین</h2>
          <span className="muted">هفته‌ی {fa(curWeek)} از {fa(totalWeeks)}</span>
        </div>
        <div className="bar big"><i style={{ width: totalPct + "%" }} /></div>
        <div className="row-head small">
          <span className="muted">{fa(Math.round(totalPct))}٪ از دوره طی شده</span>
          <span className="muted">{fa(totalWeeks - curWeek)} هفته‌ی دیگر</span>
        </div>
      </section>

      {setsEx && (
        <div className="modal-backdrop" onClick={() => setSetsEx(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2>{setsEx.name}</h2>
            <p className="muted">وزن و تکرار هر ست امروز را ثبت کن</p>
            <div className="sets-list">
              {setsRows.map((row, idx) => (
                <div key={idx} className="set-row">
                  <span className="set-idx">ست {fa(idx + 1)}</span>
                  <label>
                    وزن (کیلوگرم)
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={row.weight}
                      onChange={(e) => {
                        const copy = [...setsRows];
                        copy[idx] = { ...copy[idx], weight: e.target.value };
                        setSetsRows(copy);
                      }}
                    />
                  </label>
                  <label>
                    تکرار
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={row.reps}
                      onChange={(e) => {
                        const copy = [...setsRows];
                        copy[idx] = { ...copy[idx], reps: e.target.value };
                        setSetsRows(copy);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setSetsRows(setsRows.filter((_, i) => i !== idx))}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setSetsRows([...setsRows, { weight: "", reps: "" }])}
            >
              + ست
            </button>
            <div className="pm-actions">
              <button type="button" className="pm-buy" onClick={saveSets}>ذخیره</button>
              <button type="button" className="pm-close" onClick={() => setSetsEx(null)}>بستن</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function ExerciseRow({ e, done, isPremium, onToggle, onSets }) {
  return (
    <label className={"item" + (done ? " done" : "")}>
      <input type="checkbox" checked={done} onChange={onToggle} />
      <span className="box" />
      <div className="item-txt">
        <strong>{e.name}</strong>
        <small>{e.sets || ""}{e.rest ? " · استراحت " + e.rest : ""}</small>
      </div>
      <button
        type="button"
        className={"btn-ghost" + (isPremium ? "" : " lock-badge")}
        onClick={(ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          onSets();
        }}
      >
        جزئیات ست‌ها
      </button>
    </label>
  );
}

// ── Diet Tab ──────────────────────────────────────────────────────────────────

function DietTab({ isPremium, onOpenPremium, onPushSheet, onStartChat, requestVersion }) {
  const [plan, setPlan] = useState(null);
  const [meals, setMeals] = useState([]);
  const [logs, setLogs] = useState({});
  const [weekDietPct, setWeekDietPct] = useState({});
  const [openAlt, setOpenAlt] = useState({});
  const [myCoach, setMyCoach] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [plansRes, reqRes] = await Promise.all([
        apiFetch("/diet/plans"),
        apiFetch("/social/requests"),
      ]);
      if (!alive) return;
      if (reqRes && reqRes.ok) setMyCoach(reqRes.data.my_coach || null);

      const plans = plansRes && plansRes.ok ? plansRes.data.plans || [] : [];
      if (!plans.length) {
        setPlan(null);
        setMeals([]);
        setLoaded(true);
        return;
      }

      const p = plans[0];
      setPlan(p);
      const [mealsRes, logRes] = await Promise.all([
        apiFetch(`/diet/plans/${p.id}/meals`),
        apiFetch("/diet/log"),
      ]);
      if (!alive) return;

      setMeals(mealsRes && mealsRes.ok ? mealsRes.data.meals || [] : []);
      const lMap = {};
      if (logRes && logRes.ok) {
        (logRes.data.logs || []).forEach((l) => {
          lMap[l.meal_id] = !!l.done;
        });
      }
      setLogs(lMap);

      if (isPremium) {
        const an = await apiFetch("/profile/analytics");
        if (alive && an && an.ok) {
          const wMap = {};
          (an.data.week || []).forEach((d) => {
            if (d.dow !== todayIdx && d.diet && d.diet.pct != null) {
              wMap[d.dow] = d.diet.pct;
            }
          });
          setWeekDietPct(wMap);
        }
      }
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, [isPremium, requestVersion]);

  async function toggleMeal(m) {
    const next = !logs[m.id];
    setLogs((prev) => ({ ...prev, [m.id]: next }));
    await apiFetch("/diet/log", {
      method: "POST",
      body: JSON.stringify({ meal_id: m.id, done: next }),
    });
  }

  if (!loaded) {
    return (
      <main className="page">
        <p className="empty">در حال بارگذاری برنامه‌ی غذایی…</p>
      </main>
    );
  }

  if (!plan) {
    return (
      <main className="page">
        <h1 className="title">برنامه‌ی غذایی امروز</h1>
        <section className="nocoach-box">
          <strong>{myCoach ? "مربی شما هنوز برنامه‌ی غذایی ثبت نکرده است" : "بدون مربی برنامه‌ای ندارید"}</strong>
          <p className="sx-note">
            {myCoach
              ? `${myCoach.name} به‌زودی برنامه‌ی غذایی شما را ثبت می‌کند.`
              : "برای دریافت برنامه‌ی غذایی، ابتدا یک مربی انتخاب کنید."}
          </p>
          <button
            type="button"
            className="sx-btn primary"
            onClick={() =>
              myCoach
                ? onStartChat(myCoach.id)
                : onPushSheet({ key: "chooseCoach", title: "انتخاب مربی" })
            }
          >
            {myCoach ? "ارسال پیام به مربی" : "انتخاب مربی"}
          </button>
        </section>
      </main>
    );
  }

  const hasKcal = meals.some((m) => m.kcal != null);
  const totalKcal = meals.reduce((s, m) => s + (m.kcal || 0), 0);
  const doneKcal = meals.reduce((s, m) => s + (logs[m.id] ? m.kcal || 0 : 0), 0);
  const doneCount = meals.filter((m) => logs[m.id]).length;
  const pct = hasKcal && totalKcal ? (doneKcal / totalKcal) * 100 : meals.length ? (doneCount / meals.length) * 100 : 0;
  const C = 2 * Math.PI * 52;

  const totalWeeks = plan.weeks || 1;
  let curWeek = 1;
  if (plan.assigned_at) {
    const assigned = new Date(String(plan.assigned_at).replace(" ", "T") + "Z");
    const daysIn = Math.max(0, Math.floor((Date.now() - assigned.getTime()) / 86400000));
    curWeek = Math.min(totalWeeks, Math.floor(daysIn / 7) + 1);
  }
  const coursePct = (curWeek / totalWeeks) * 100;

  return (
    <main className="page">
      <h1 className="title">برنامه‌ی غذایی امروز</h1>

      <button
        type="button"
        className="plan-btn"
        onClick={() => onPushSheet({ key: "fullDiet", title: "برنامه‌ی کامل غذایی", meals, logs, plan })}
      >
        <img className="sx-ic" src="/icons/calendar.svg" alt="" />
        <span>مشاهده‌ی کل برنامه‌ی غذایی</span>
      </button>

      <section className="card progress-card">
        <div className="ring-wrap">
          <svg className="ring" viewBox="0 0 120 120" aria-hidden="true">
            <circle className="ring-bg" cx="60" cy="60" r="52" />
            <circle
              className="ring-fill"
              cx="60"
              cy="60"
              r="52"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct / 100)}
            />
          </svg>
          <div className="ring-text">
            <strong>{fa(Math.round(pct))}٪</strong>
            <span>انجام‌شده</span>
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <strong>{hasKcal ? `${fa(doneKcal)} از ${fa(totalKcal)} کیلوکالری` : `${fa(doneCount)} از ${fa(meals.length)} وعده`}</strong>
          <p className="muted" style={{ marginTop: "0.3rem" }}>{plan.name}</p>
        </div>
      </section>

      <section className="card">
        <div className="row-head">
          <h2>کل دوره‌ی رژیم</h2>
          <span className="muted">هفته‌ی {fa(curWeek)} از {fa(totalWeeks)}</span>
        </div>
        <div className="bar big"><i style={{ width: coursePct + "%" }} /></div>
        <div className="row-head small">
          <span className="muted">{fa(Math.round(coursePct))}٪ از رژیم طی شده</span>
          <span className="muted">{fa(totalWeeks - curWeek)} هفته مانده</span>
        </div>
      </section>

      <section className="card">
        <div className="row-head">
          <h2>پایبندی این هفته</h2>
        </div>
        <div className="week">
          {DAY_SHORT.map((lbl, i) => {
            const v = i === todayIdx ? pct : (weekDietPct[i] ?? 0);
            return (
              <div key={i} className={"day" + (i === todayIdx ? " today" : "")}>
                <div className="col"><i style={{ height: Math.max(v, 4) + "%" }} /></div>
                <span>{lbl}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="meals">
        {!meals.length && <p className="empty">هنوز وعده‌ای ثبت نشده است.</p>}
        {meals.map((m) => {
          const isDone = !!logs[m.id];
          return (
            <article key={m.id} className={"meal" + (isDone ? " done" : "")}>
              <button
                type="button"
                className="check-btn"
                aria-label="ثبت انجام"
                onClick={() => toggleMeal(m)}
              >
                {isDone ? "✓" : ""}
              </button>
              <div className="meal-body">
                <div className="row-head" style={{ marginBottom: 0 }}>
                  <h3>{m.name}</h3>
                  <span className="muted">{m.time || ""}</span>
                </div>
                <p className="items">{m.items || ""}</p>
                {isPremium && m.alt && openAlt[m.id] && (
                  <p className="alt">پیشنهاد جایگزین: {m.alt}</p>
                )}
                <div className="meal-foot">
                  <span className="kcal">
                    {isPremium && m.kcal != null ? `${fa(m.kcal)} کیلوکالری` : ""}
                  </span>
                  {isPremium ? (
                    m.alt && (
                      <button
                        type="button"
                        className="alt-btn"
                        onClick={() => setOpenAlt((p) => ({ ...p, [m.id]: !p[m.id] }))}
                      >
                        جایگزین
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      className="lock-mini"
                      onClick={() => onOpenPremium("محاسبه‌ی کالری و پیشنهاد جایگزین")}
                    >
                      🔒 کالری و جایگزین
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}

// ── Athlete Chat Tab ──────────────────────────────────────────────────────────

function AthleteChatTab({
  isPremium,
  onOpenPremium,
  onPushSheet,
  openPeerId,
  clearOpenPeer,
  notify,
  requestVersion,
}) {
  const [tab, setTab] = useState("coach"); // coach | forum | search
  const [convs, setConvs] = useState([]);
  const [dmMsgs, setDmMsgs] = useState([]);
  const [forums, setForums] = useState([]);
  const [activeForumId, setActiveForumId] = useState(null);
  const [forumMsgs, setForumMsgs] = useState([]);
  const [text, setText] = useState("");
  const [priority, setPriority] = useState(false);

  const myCoach = convs[0] || null;

  async function loadConvsAndDM() {
    const res = await apiFetch("/chat/conversations");
    if (res && res.ok) {
      const list = res.data.conversations || [];
      setConvs(list);
      const target = list.find((c) => c.id === openPeerId) || list[0];
      if (target) {
        const mRes = await apiFetch(`/chat/messages/${target.id}`);
        if (mRes && mRes.ok) setDmMsgs(mRes.data.messages || []);
      } else {
        setDmMsgs([]);
      }
    }
  }

  async function loadForumsAndMsgs(selId) {
    const res = await apiFetch("/chat/forums");
    if (res && res.ok) {
      const list = res.data.forums || [];
      setForums(list);
      const fid = selId || (list.some((f) => f.id === activeForumId) ? activeForumId : list[0]?.id);
      setActiveForumId(fid || null);
      if (fid) {
        const mRes = await apiFetch(`/chat/forums/${fid}/messages`);
        if (mRes && mRes.ok) setForumMsgs(mRes.data.messages || []);
      } else {
        setForumMsgs([]);
      }
    }
  }

  useEffect(() => {
    loadConvsAndDM();
    loadForumsAndMsgs();
    if (openPeerId) {
      setTab("coach");
      clearOpenPeer();
    }
  }, [requestVersion, openPeerId]);

  useEffect(() => {
    const id = setInterval(() => {
      if (tab === "coach") loadConvsAndDM();
      else if (tab === "forum") loadForumsAndMsgs();
    }, 4000);
    return () => clearInterval(id);
  }, [tab, activeForumId]);

  async function sendDM(e) {
    e.preventDefault();
    if (!text.trim() || !myCoach) return;
    const res = await apiFetch("/chat/messages", {
      method: "POST",
      body: JSON.stringify({ receiver_id: myCoach.id, text: text.trim(), is_priority: priority }),
    });
    if (res && res.ok) {
      setText("");
      await loadConvsAndDM();
    } else {
      notify(res?.data?.error || "ارسال پیام ناموفق بود.");
    }
  }

  async function sendForum(e) {
    e.preventDefault();
    if (!text.trim() || !activeForumId) return;
    const res = await apiFetch(`/chat/forums/${activeForumId}/messages`, {
      method: "POST",
      body: JSON.stringify({ text: text.trim() }),
    });
    if (res && res.ok) {
      setText("");
      await loadForumsAndMsgs(activeForumId);
    } else {
      notify(res?.data?.error || "ارسال پیام ناموفق بود.");
    }
  }

  const activeForum = forums.find((f) => f.id === activeForumId);

  return (
    <main className="chat-page">
      <header className="chat-header">
        <div className="tabs" role="tablist">
          <button type="button" className={"tab" + (tab === "coach" ? " active" : "")} onClick={() => setTab("coach")}>
            مربی من
          </button>
          <button type="button" className={"tab" + (tab === "forum" ? " active" : "")} onClick={() => setTab("forum")}>
            تالار گفت‌وگو
          </button>
          <button type="button" className={"tab" + (tab === "search" ? " active" : "")} onClick={() => setTab("search")}>
            جست‌وجو
          </button>
        </div>
      </header>

      {tab === "coach" && (
        <section className="chat-body">
          {!myCoach ? (
            <div className="nocoach-box">
              <strong>هنوز مربی ندارید</strong>
              <p className="sx-note">برای گفت‌وگو با مربی، ابتدا یک مربی انتخاب کنید.</p>
              <button
                type="button"
                className="sx-btn primary"
                onClick={() => onPushSheet({ key: "chooseCoach", title: "انتخاب مربی" })}
              >
                انتخاب مربی
              </button>
            </div>
          ) : (
            <>
              <div
                className="peer clickable"
                role="button"
                tabIndex={0}
                onClick={() => onPush({ key: "profile", title: myCoach.name, userId: myCoach.id })}
              >
                <div className="avatar">{myCoach.name[0]}</div>
                <div>
                  <div className="peer-name">{myCoach.name}</div>
                  <div className="peer-status">
                    {myCoach.unread > 0 ? `${fa(myCoach.unread)} پیام خوانده‌نشده` : "همه‌ی پیام‌ها خوانده شد"}
                  </div>
                </div>
                <span className="peer-go">‹</span>
              </div>

              <div className="messages">
                {!dmMsgs.length && <p className="empty">گفت‌وگو را شروع کنید.</p>}
                {dmMsgs.map((m) => (
                  <div
                    key={m.id}
                    className={"msg " + (m.mine ? "out" : "in") + (m.is_priority ? " priority" : "")}
                  >
                    {m.text}
                    <span className="time">{msgTime(m.created_at)}</span>
                  </div>
                ))}
              </div>

              <form className={"composer" + (priority ? " is-priority" : "")} onSubmit={sendDM}>
                <button
                  type="button"
                  className={"priority-btn" + (isPremium ? "" : " lock-badge")}
                  aria-pressed={priority}
                  title="پیام اولویت‌دار (Premium)"
                  onClick={() => {
                    if (!isPremium) onOpenPremium("ارسال پیام اولویت‌دار");
                    else setPriority(!priority);
                  }}
                >
                  ★
                </button>
                <input
                  type="text"
                  placeholder="پیام خود را بنویسید…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <button type="submit" className="send-btn" aria-label="ارسال">➤</button>
              </form>
            </>
          )}
        </section>
      )}

      {tab === "forum" && (
        <section className="chat-body">
          <div
            className={"peer" + (activeForum ? " clickable" : "")}
            onClick={() => activeForum && onPush({ key: "members", title: activeForum.name, forumId: activeForum.id })}
          >
            <div className="avatar group">گ</div>
            <div style={{ flex: 1 }}>
              <div className="peer-name">تالار گفت‌وگو</div>
              <select
                className="forum-select"
                value={activeForumId || ""}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const id = parseInt(e.target.value, 10);
                  setActiveForumId(id);
                  loadForumsAndMsgs(id);
                }}
              >
                {!forums.length && <option value="">تالاری وجود ندارد</option>}
                {forums.map((f) => (
                  <option key={f.id} value={f.id}>{f.name} ({fa(f.members)} عضو)</option>
                ))}
              </select>
            </div>
            {activeForum && <span className="peer-go">‹</span>}
          </div>

          <div className="messages">
            {!activeForum && <p className="empty">مربی شما هنوز تالاری نساخته است.</p>}
            {activeForum && !forumMsgs.length && <p className="empty">هنوز پیامی در این تالار نیست.</p>}
            {forumMsgs.map((m) => (
              <div key={m.id} className={"msg " + (m.mine ? "out" : "in")}>
                {!m.mine && (
                  <span className="sender">
                    {m.sender_role === "coach" ? `${m.sender_name} · مربی` : m.sender_name}
                  </span>
                )}
                {m.text}
                <span className="time">{msgTime(m.created_at)}</span>
              </div>
            ))}
          </div>

          <form className="composer" onSubmit={sendForum}>
            <input
              type="text"
              placeholder="پیام به گروه…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="send-btn" aria-label="ارسال">➤</button>
          </form>
        </section>
      )}

      {tab === "search" && (
        <section className="chat-body">
          <SearchBox
            onOpenProfile={(id) => onPush({ key: "profile", title: "پروفایل", userId: id })}
            onStartChat={() => setTab("coach")}
          />
        </section>
      )}
    </main>
  );
}

// ── Athlete Profile Tab ───────────────────────────────────────────────────────

function AthleteProfileTab({
  user,
  isPremium,
  onUserUpdated,
  onLogout,
  onOpenPremium,
  onPushSheet,
  onStartChat,
  onRequestsChanged,
  requestVersion,
  cartCount,
  notify,
}) {
  const [profile, setProfile] = useState({});
  const [reqInfo, setReqInfo] = useState({ my_coach: null, pending: null, notice: null });
  const [leaguesData, setLeaguesData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [game, setGame] = useState(null);
  const [medals, setMedals] = useState([]);

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ first: "", last: "", height: "", weight: "", city: "", country: "" });

  // Edit medals state
  const [medalsEditing, setMedalsEditing] = useState(false);
  const [medalsDraft, setMedalsDraft] = useState([]);

  // Add record state
  const [recName, setRecName] = useState("");
  const [recWeight, setRecWeight] = useState("");

  // Log weight state
  const [logW, setLogW] = useState("");
  const [logFat, setLogFat] = useState("");

  async function loadAll() {
    const [pRes, rRes, lRes, mRes] = await Promise.all([
      apiFetch("/profile"),
      apiFetch("/social/requests"),
      apiFetch("/social/leagues"),
      apiFetch("/social/medals"),
    ]);
    if (pRes && pRes.ok) {
      const merged = { ...pRes.data.user, ...pRes.data.profile };
      setProfile(merged);
      setForm({
        first: merged.first_name || "",
        last: merged.last_name || "",
        height: merged.height ?? "",
        weight: merged.weight ?? "",
        city: merged.city || "",
        country: merged.country || "",
      });
    }
    if (rRes && rRes.ok) setReqInfo(rRes.data);
    if (lRes && lRes.ok) setLeaguesData(lRes.data);
    if (mRes && mRes.ok) setMedals(mRes.data.medals || []);

    if (isPremium) {
      const [anRes, gRes] = await Promise.all([
        apiFetch("/profile/analytics"),
        apiFetch("/profile/game"),
      ]);
      if (anRes && anRes.ok) setAnalytics(anRes.data);
      if (gRes && gRes.ok) setGame(gRes.data);
    }
  }

  useEffect(() => {
    loadAll();
  }, [isPremium, requestVersion]);

  async function toggleEditProfile() {
    if (!editing) {
      setEditing(true);
      return;
    }
    const body = {
      first_name: form.first.trim() || undefined,
      last_name: form.last.trim() || undefined,
      city: form.city.trim() || undefined,
      country: form.country.trim() || undefined,
      height: parseFloat(form.height) || undefined,
      weight: parseFloat(form.weight) || undefined,
    };
    const res = await apiFetch("/profile", { method: "PATCH", body: JSON.stringify(body) });
    if (res && res.ok) {
      setEditing(false);
      notify("پروفایل ذخیره شد");
      onUserUpdated();
      loadAll();
    } else {
      notify(res?.data?.error || "خطا در ذخیره پروفایل");
    }
  }

  async function saveMedals() {
    const clean = medalsDraft.map((m) => ({ t: m.t.trim(), s: (m.s || "").trim() })).filter((m) => m.t);
    const res = await apiFetch("/social/medals", {
      method: "PUT",
      body: JSON.stringify({ medals: clean }),
    });
    if (res && res.ok) {
      setMedals(res.data.medals || []);
      setMedalsEditing(false);
      notify("مدال‌ها ذخیره شد");
    }
  }

  async function addRecord(e) {
    e.preventDefault();
    const res = await apiFetch("/profile/records", {
      method: "POST",
      body: JSON.stringify({ exercise_name: recName.trim(), weight: parseFloat(recWeight) }),
    });
    if (res && res.ok) {
      setRecName("");
      setRecWeight("");
      notify("رکورد ثبت شد 🎉");
      loadAll();
    } else {
      notify(res?.data?.error || "خطا در ثبت رکورد");
    }
  }

  async function submitWeightLog(e) {
    e.preventDefault();
    if (!logW && !logFat) return;
    const res = await apiFetch("/profile/weight", {
      method: "POST",
      body: JSON.stringify({
        weight: logW ? parseFloat(logW) : null,
        body_fat: logFat ? parseFloat(logFat) : null,
      }),
    });
    if (res && res.ok) {
      setLogW("");
      setLogFat("");
      notify("اندازه‌گیری ثبت شد");
      loadAll();
    } else {
      notify(res?.data?.error || "خطا در ثبت وزن");
    }
  }

  async function ackNotice(id) {
    await apiFetch(`/social/requests/${id}/ack`, { method: "POST" });
    onRequestsChanged();
    loadAll();
  }

  async function cancelRequest(id) {
    const res = await apiFetch(`/social/requests/${id}/cancel`, { method: "POST" });
    if (res && res.ok) {
      notify("درخواست لغو شد");
      onRequestsChanged();
      loadAll();
    }
  }

  async function removeMyCoach() {
    if (!window.confirm("مطمئن هستید می‌خواهید مربی خود را حذف کنید؟")) return;
    const res = await apiFetch("/social/my-coach", { method: "DELETE" });
    if (res && res.ok) {
      notify("مربی حذف شد");
      onRequestsChanged();
      loadAll();
    }
  }

  const bmi =
    profile.height && profile.weight
      ? fa(profile.weight / Math.pow(profile.height / 100, 2), 1)
      : "—";

  const myCat = leaguesData?.my_category;
  const myLeagueRows = myCat
    ? [...(leaguesData.leagues[myCat] || [])].sort((a, b) => b.xp - a.xp)
    : [];
  const myLeagueIdx = myLeagueRows.findIndex((r) => r.is_me);

  return (
    <main className="page">
      <section className="card head">
        <div className="avatar big">{(profile.first_name || user?.first_name || "؟")[0]}</div>
        <div className="head-info">
          <h1>{`${profile.first_name || ""} ${profile.last_name || ""}`.trim() || "—"}</h1>
          <p className="muted">{`${profile.city || "—"}، ${profile.country || "—"}`}</p>
          <p className="muted">
            {reqInfo.my_coach ? (
              <>
                مربی:{" "}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    onPushSheet({ key: "profile", title: reqInfo.my_coach.name, userId: reqInfo.my_coach.id })
                  }
                >
                  {reqInfo.my_coach.name}
                </button>
              </>
            ) : (
              "بدون مربی"
            )}
          </p>
        </div>
        {isPremium ? (
          <span className="tag">Premium</span>
        ) : (
          <button type="button" className="tag upgrade" onClick={() => onOpenPremium("upgrade")}>
            ارتقا به Premium
          </button>
        )}
      </section>

      <section className="stats4">
        <div className="stat"><strong>{profile.height ? fa(profile.height) : "—"}</strong><span>قد (سانتی‌متر)</span></div>
        <div className="stat"><strong>{profile.weight ? fa(profile.weight, 1) : "—"}</strong><span>وزن (کیلوگرم)</span></div>
        <div className="stat"><strong>{bmi}</strong><span>BMI</span></div>
        <div className="stat"><strong>{reqInfo.my_coach ? "۱" : "۰"}</strong><span>مربی فعال</span></div>
      </section>

      {/* My Coach Card */}
      <section className="card" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
        <div className="row-head" style={{ marginBottom: 0 }}>
          <h2>مربی من</h2>
        </div>

        {reqInfo.notice && (
          <div className={"sx-banner " + reqInfo.notice.status}>
            <span>
              {reqInfo.notice.status === "accepted"
                ? `درخواست شما پذیرفته شد؛ ${reqInfo.notice.coach_name} اکنون مربی شماست.`
                : `درخواست شما برای ${reqInfo.notice.coach_name} رد شد.`}
            </span>
            <button type="button" className="sx-mini" onClick={() => ackNotice(reqInfo.notice.id)}>
              متوجه شدم
            </button>
          </div>
        )}

        {reqInfo.my_coach ? (
          <div
            className="sx-row nohover"
            role="button"
            tabIndex={0}
            onClick={() =>
              onPushSheet({ key: "profile", title: reqInfo.my_coach.name, userId: reqInfo.my_coach.id })
            }
          >
            <div className="sx-av coach">{reqInfo.my_coach.name[0]}</div>
            <div className="sx-rowbody">
              <strong>{reqInfo.my_coach.name}</strong>
              <span>{reqInfo.my_coach.city} · {fa(reqInfo.my_coach.years)} سال سابقه</span>
            </div>
          </div>
        ) : (
          <p className="sx-note">
            هنوز مربی ندارید. با انتخاب مربی، برنامه‌ی تمرین و تغذیه‌ی خود را از او دریافت می‌کنید.
          </p>
        )}

        {reqInfo.pending && (
          <div className="sx-banner pending">
            <span>درخواست شما برای {reqInfo.pending.coach_name} در انتظار تأیید است.</span>
            <button type="button" className="sx-mini" onClick={() => cancelRequest(reqInfo.pending.id)}>
              لغو درخواست
            </button>
          </div>
        )}

        <div className="sx-mini-row">
          {reqInfo.my_coach ? (
            <>
              <button type="button" className="sx-mini" onClick={() => onStartChat(reqInfo.my_coach.id)}>پیام</button>
              <button
                type="button"
                className="sx-mini"
                disabled={!!reqInfo.pending}
                onClick={() => onPushSheet({ key: "chooseCoach", title: "انتخاب مربی" })}
              >
                تغییر مربی
              </button>
              <button type="button" className="sx-mini danger" onClick={removeMyCoach}>حذف مربی</button>
            </>
          ) : (
            <button
              type="button"
              className="sx-mini primary"
              disabled={!!reqInfo.pending}
              onClick={() => onPushSheet({ key: "chooseCoach", title: "انتخاب مربی" })}
            >
              انتخاب مربی
            </button>
          )}
        </div>
      </section>

      {/* My League Card */}
      <section className="card" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
        <div className="row-head" style={{ marginBottom: 0 }}>
          <h2 style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <img className="sx-ic" src="/icons/trophy.svg" alt="" />
            <span>لیگ من</span>
          </h2>
          {myCat && <span className="sx-chip">لیگ {myCat}</span>}
        </div>
        {!myCat ? (
          <p className="sx-note">
            هنوز در هیچ لیگی نیستید. وقتی مربی برای شما دسته (مبتدی، کاهش وزن یا حجم) انتخاب کند وارد لیگ می‌شوید.
          </p>
        ) : (
          <>
            <div className="sx-lsum">
              <strong>رتبه‌ی {fa(myLeagueIdx + 1)} از {fa(myLeagueRows.length)}</strong>
              <span>
                {myLeagueIdx > 0
                  ? `${fa(myLeagueRows[myLeagueIdx - 1].xp - myLeagueRows[myLeagueIdx].xp)} XP تا رتبه‌ی ${fa(myLeagueIdx)}`
                  : "شما در صدر لیگ هستید"}
              </span>
            </div>
            <div className="sx-list">
              {myLeagueRows.slice(0, 3).map((r, i) => (
                <div
                  key={r.id}
                  className={"sx-row" + (r.is_me ? " mine" : "")}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPushSheet({ key: "profile", title: r.name, userId: r.id })}
                >
                  <span className={"sx-rank r" + (i + 1)}>{fa(i + 1)}</span>
                  <div className="sx-av">{r.name[0]}</div>
                  <div className="sx-rowbody">
                    <strong>{r.name}</strong>
                    <span>سطح {fa(r.level)}</span>
                  </div>
                  <strong className="sx-xp">{fa(r.xp)} XP</strong>
                </div>
              ))}
            </div>
          </>
        )}
        <button
          type="button"
          className="sx-btn wide"
          onClick={() => onPushSheet({ key: "leagues", title: "لیگ‌های رقابتی" })}
        >
          مشاهده‌ی جدول لیگ‌ها
        </button>
      </section>

      {isPremium ? (
        <>
          {game && (
            <section className="card">
              <div className="row-head">
                <h2>سطح {fa(game.level)}</h2>
                <span className="muted">{fa(game.xp_into_level)} / {fa(game.xp_per_level)} XP</span>
              </div>
              <div className="bar"><i style={{ width: (game.xp_into_level / game.xp_per_level) * 100 + "%" }} /></div>
              <div className="mini-stats">
                <div><strong>{fa(game.streak)}</strong><span>روز استمرار</span></div>
                <div><strong>{fa(game.coins)}</strong><span>سکه</span></div>
                <div><strong>{fa(game.rank)}</strong><span>رتبه در جدول</span></div>
              </div>
              <div className="badges">
                {(game.badges || []).map((b) => (
                  <span key={b.t} className={"chip" + (b.on ? " on" : "")}>
                    {(b.on ? "✓ " : "قفل · ") + b.t}
                  </span>
                ))}
              </div>
            </section>
          )}

          {analytics && (
            <section className="card">
              <div className="row-head">
                <h2>روند وزن و چربی</h2>
                <span className="muted">۳۰ روز اخیر</span>
              </div>
              <WeightSvgChart series={analytics.weight_series || []} />
              <form className="rec-form" onSubmit={submitWeightLog}>
                <label className="field">
                  وزن امروز (کیلو)
                  <input type="number" step="0.1" min="20" value={logW} onChange={(e) => setLogW(e.target.value)} />
                </label>
                <label className="field">
                  چربی (٪ اختیاری)
                  <input type="number" step="0.1" min="2" max="60" value={logFat} onChange={(e) => setLogFat(e.target.value)} />
                </label>
                <button type="submit" className="btn-ghost">ثبت وزن</button>
              </form>
            </section>
          )}

          {analytics && (
            <section className="card">
              <div className="row-head">
                <h2>گزارش پیشرفت</h2>
                <button type="button" className="btn-ghost" onClick={() => window.print()}>📄 دریافت گزارش</button>
              </div>
              <div className="mini-stats">
                <div><strong>{fa(analytics.totals?.sessions || 0)}</strong><span>جلسات ثبت‌شده</span></div>
                <div><strong>{fa(analytics.totals?.streak || 0)}</strong><span>روز استمرار</span></div>
                <div><strong>{fa(analytics.totals?.total_done || 0)}</strong><span>مجموع تیک‌ها</span></div>
              </div>
            </section>
          )}

          <section className="card">
            <div className="row-head"><h2>رکوردهای شخصی</h2></div>
            <ul className="medals">
              {!(analytics?.records || []).length && <li>هنوز رکوردی ثبت نشده. اولین رکوردت را ثبت کن!</li>}
              {(analytics?.records || []).map((r) => (
                <li key={r.id}>
                  <strong>{r.exercise_name} — {fa(r.weight, 1)} کیلو × {fa(r.reps)}</strong>
                  <small>{new Date(String(r.created_at).replace(" ", "T") + "Z").toLocaleDateString("fa-IR")}</small>
                </li>
              ))}
            </ul>
            <form className="rec-form" onSubmit={addRecord}>
              <label className="field">حرکت<input required placeholder="مثلاً ددلیفت" value={recName} onChange={(e) => setRecName(e.target.value)} /></label>
              <label className="field">وزن (کیلو)<input type="number" step="0.5" min="1" required value={recWeight} onChange={(e) => setRecWeight(e.target.value)} /></label>
              <button type="submit" className="btn-ghost">ثبت رکورد</button>
            </form>
          </section>
        </>
      ) : (
        <button
          type="button"
          className="lock-card"
          onClick={() => onOpenPremium("تحلیل پیشرفته، نمودار وزن و چربی، رکوردها و گزارش")}
        >
          <span className="lock-ico">🔒</span>
          <span>
            <strong>تحلیل پیشرفته، نمودارها و رکوردها</strong>
            <small>روند وزن و چربی، گزارش پیشرفت، گیمیفیکیشن و ثبت رکورد شخصی</small>
          </span>
          <span className="pro">Premium</span>
        </button>
      )}

      {/* Editable Medals */}
      <section className="card">
        <div className="row-head">
          <h2>مدال‌ها و افتخارات</h2>
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (!medalsEditing) {
                setMedalsDraft(medals.length ? medals.map((m) => ({ ...m })) : [{ t: "", s: "" }]);
                setMedalsEditing(true);
              } else {
                saveMedals();
              }
            }}
          >
            {medalsEditing ? "ذخیره" : "ویرایش"}
          </button>
        </div>
        {!medalsEditing ? (
          !medals.length ? (
            <p className="muted">هنوز مدالی ثبت نشده. با «ویرایش» اضافه کنید.</p>
          ) : (
            <ul className="medals">
              {medals.map((m, i) => (
                <li key={m.id || i}>
                  <strong>{m.t}</strong>
                  {m.s && <small>{m.s}</small>}
                </li>
              ))}
            </ul>
          )
        ) : (
          <>
            <ul className="medals">
              {medalsDraft.map((m, i) => (
                <li key={i} className="m-edit">
                  <input
                    placeholder="عنوان مدال"
                    value={m.t}
                    onChange={(e) => {
                      const d = [...medalsDraft];
                      d[i] = { ...d[i], t: e.target.value };
                      setMedalsDraft(d);
                    }}
                  />
                  <input
                    placeholder="مسابقه و سال (اختیاری)"
                    value={m.s || ""}
                    onChange={(e) => {
                      const d = [...medalsDraft];
                      d[i] = { ...d[i], s: e.target.value };
                      setMedalsDraft(d);
                    }}
                  />
                  <button
                    type="button"
                    className="m-del"
                    onClick={() => setMedalsDraft(medalsDraft.filter((_, idx) => idx !== i))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <div className="medals-bar">
              <button type="button" onClick={() => setMedalsDraft([...medalsDraft, { t: "", s: "" }])}>
                + افزودن مدال
              </button>
              <button type="button" onClick={() => setMedalsEditing(false)}>انصراف</button>
            </div>
          </>
        )}
      </section>

      {/* Personal Info Form */}
      <form className={"card" + (editing ? " editing" : "")}>
        <div className="row-head">
          <h2>اطلاعات شخصی</h2>
          <button type="button" className="btn" onClick={toggleEditProfile}>
            {editing ? "ذخیره" : "ویرایش"}
          </button>
        </div>
        <div className="fields">
          <label className="field">نام<input disabled={!editing} value={form.first} onChange={(e) => setForm({ ...form, first: e.target.value })} /></label>
          <label className="field">نام خانوادگی<input disabled={!editing} value={form.last} onChange={(e) => setForm({ ...form, last: e.target.value })} /></label>
          <label className="field">قد (سانتی‌متر)<input type="number" disabled={!editing} value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })} /></label>
          <label className="field">وزن (کیلوگرم)<input type="number" step="0.1" disabled={!editing} value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} /></label>
          <label className="field">شهر<input disabled={!editing} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
          <label className="field">کشور<input disabled={!editing} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></label>
        </div>
      </form>

      {/* Shopping Cart Shortcut */}
      <section className="card toggle-row">
        <div>
          <strong>سبد خرید</strong>
          <p className="muted">محصولات انتخاب‌شده از فروشگاه مربی‌ها</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => onPushSheet({ key: "cart", title: "سبد خرید" })}
        >
          مشاهده{cartCount > 0 && <span className="sx-count">{fa(cartCount)}</span>}
        </button>
      </section>

      <section className="card toggle-row">
        <div>
          <strong>خروج از حساب</strong>
          <p className="muted">پاک‌سازی توکن و بازگشت به صفحه‌ی ورود</p>
        </div>
        <button type="button" className="btn ghost" onClick={onLogout}>خروج</button>
      </section>
    </main>
  );
}

function WeightSvgChart({ series }) {
  const pts = series.filter((x) => x.weight != null).map((x) => x.weight);
  if (!pts.length) {
    return <p className="muted">هنوز داده‌ی وزنی ثبت نشده.</p>;
  }
  const W = 320, H = 140, px = 16, py = 20;
  const min = Math.min(...pts) - 1;
  const max = Math.max(...pts) + 1;
  const span = Math.max(max - min, 0.1);
  const coords = pts.map((w, i) => [
    px + (i / Math.max(pts.length - 1, 1)) * (W - 2 * px),
    py + (1 - (w - min) / span) * (H - 2 * py - 14),
  ]);
  const line = coords.map((p) => p.join(",")).join(" ");
  const area = `${px},${H - 14} ${line} ${W - px},${H - 14}`;
  const last = coords[coords.length - 1];

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="نمودار وزن">
      <polygon points={area} className="c-area" />
      <polyline points={line} className="c-line" />
      {coords.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="3" className="c-dot" />
      ))}
      <circle cx={last[0]} cy={last[1]} r="5" className="c-last" />
    </svg>
  );
}
