import { useEffect, useState } from "react";
import { apiFetch, CATS, DAY_NAMES, fa, fmtPrice, msgTime } from "../api";
import SearchBox from "../components/SearchBox";

const todayIdx = (new Date().getDay() + 1) % 7;

export default function CoachApp({
  user,
  onUserUpdated,
  onLogout,
  onOpenPremium,
  onPushSheet,
  notify,
  cartCount,
  requestVersion,
  onRequestsChanged,
  pendingChatPeer,
  clearPendingChatPeer,
}) {
  const [view, setView] = useState("athletes");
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
    { key: "athletes", label: "ورزشکاران", icon: "/icons/users.png", activeIcon: "/icons/users.svg" },
    { key: "programs", label: "برنامه‌ها", icon: "/icons/dumbbell-ray.png", activeIcon: "/icons/dumbbell-ray.svg" },
    { key: "profile", label: "پروفایل", icon: "/icons/user.png", activeIcon: "/icons/user.svg" },
  ];

  function startChatWith(athleteId) {
    setChatPeerToOpen(athleteId);
    setView("chat");
  }

  return (
    <>
      {view === "athletes" && (
        <CoachAthletesTab
          isPremium={isPremium}
          onOpenPremium={onOpenPremium}
          onPushSheet={onPushSheet}
          onStartChat={startChatWith}
          onGoPrograms={() => setView("programs")}
          onGoSettings={() => setView("profile")}
          onRequestsChanged={onRequestsChanged}
          requestVersion={requestVersion}
          notify={notify}
        />
      )}
      {view === "programs" && (
        <CoachProgramsTab isPremium={isPremium} onOpenPremium={onOpenPremium} notify={notify} />
      )}
      {view === "chat" && (
        <CoachChatTab
          isPremium={isPremium}
          onOpenPremium={onOpenPremium}
          onPushSheet={onPushSheet}
          openPeerId={chatPeerToOpen}
          clearOpenPeer={() => setChatPeerToOpen(null)}
          notify={notify}
        />
      )}
      {view === "profile" && (
        <CoachProfileTab
          user={user}
          isPremium={isPremium}
          onUserUpdated={onUserUpdated}
          onLogout={onLogout}
          onOpenPremium={onOpenPremium}
          onPushSheet={onPushSheet}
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

// ── Coach Athletes Tab ────────────────────────────────────────────────────────

function CoachAthletesTab({
  isPremium,
  onOpenPremium,
  onPushSheet,
  onStartChat,
  onGoPrograms,
  onGoSettings,
  onRequestsChanged,
  requestVersion,
  notify,
}) {
  const [athletes, setAthletes] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [leaguesData, setLeaguesData] = useState(null);
  const [settings, setSettings] = useState({ idle_days: 3, auto_remind: false, alert_weight: false, alert_pr: false });
  const [filter, setFilter] = useState("همه");
  const [dismissed, setDismissed] = useState({});
  const [reminded, setReminded] = useState({});
  const [detailsMap, setDetailsMap] = useState({});

  const [newEmail, setNewEmail] = useState("");
  const [newCat, setNewCat] = useState("");

  async function loadAll() {
    const [aRes, rRes, lRes, sRes] = await Promise.all([
      apiFetch("/coach/athletes"),
      apiFetch("/social/requests"),
      apiFetch("/social/leagues"),
      apiFetch("/coach/settings"),
    ]);
    if (aRes && aRes.ok) setAthletes(aRes.data.athletes || []);
    if (rRes && rRes.ok) setIncoming(rRes.data.incoming || []);
    if (lRes && lRes.ok) setLeaguesData(lRes.data);
    if (sRes && sRes.ok && sRes.data.settings) setSettings(sRes.data.settings);
  }

  useEffect(() => {
    loadAll();
  }, [requestVersion]);

  async function handleRequest(id, action) {
    const res = await apiFetch(`/social/requests/${id}/${action}`, { method: "POST" });
    if (res && res.ok) {
      notify(res.data.message || "انجام شد");
      onRequestsChanged();
      loadAll();
    } else if (res?.data?.premium) {
      onOpenPremium("افزودن بیشتر از ۵ ورزشکار");
    } else {
      notify(res?.data?.error || "خطا");
    }
  }

  async function addAthlete(e) {
    e.preventDefault();
    const email = newEmail.trim();
    if (!email) return;
    const res = await apiFetch("/coach/athletes", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    if (!res || !res.ok) {
      if (res?.data?.premium) onOpenPremium("افزودن بیشتر از ۵ ورزشکار");
      else notify(res?.data?.error || "خطا در افزودن ورزشکار");
      return;
    }
    if (newCat && isPremium) {
      await apiFetch(`/coach/athletes/${res.data.athlete.id}/category`, {
        method: "PATCH",
        body: JSON.stringify({ category: newCat }),
      });
    }
    setNewEmail("");
    notify(res.data.message || "ورزشکار اضافه شد");
    loadAll();
  }

  async function changeCategory(athleteId, category) {
    const res = await apiFetch(`/coach/athletes/${athleteId}/category`, {
      method: "PATCH",
      body: JSON.stringify({ category }),
    });
    if (res && res.ok) {
      notify("دسته‌بندی ذخیره شد");
      loadAll();
    } else {
      notify(res?.data?.error || "خطا در ذخیره دسته");
    }
  }

  async function removeAthlete(a) {
    if (!window.confirm(`آیا می‌خواهید ${a.name} را از لیست ورزشکاران خود حذف کنید؟`)) return;
    const res = await apiFetch(`/social/athletes/${a.id}`, { method: "DELETE" });
    if (res && res.ok) {
      notify("ورزشکار حذف شد");
      onRequestsChanged();
      loadAll();
    }
  }

  async function loadDetail(athleteId) {
    if (!isPremium || detailsMap[athleteId]) return;
    setDetailsMap((p) => ({ ...p, [athleteId]: { loading: true } }));
    const res = await apiFetch(`/coach/athletes/${athleteId}/detail`);
    setDetailsMap((p) => ({
      ...p,
      [athleteId]: res && res.ok ? res.data : { error: true },
    }));
  }

  async function sendReminder(alertItem) {
    const res = await apiFetch("/chat/messages", {
      method: "POST",
      body: JSON.stringify({
        receiver_id: alertItem.x.id,
        text: "یادآوری: لطفاً تمرین‌ها و وعده‌های غذایی امروزت را ثبت کن 💪",
      }),
    });
    if (res && res.ok) {
      setReminded((p) => ({ ...p, [alertItem.key]: true }));
      notify(`یادآوری برای ${alertItem.x.name} ارسال شد`);
    } else {
      notify(res?.data?.error || "خطا در ارسال یادآوری");
    }
  }

  const idleThreshold = settings.idle_days || 3;
  const activeToday = athletes.filter((x) => x.idle === 0).length;
  const needAttn = athletes.filter((x) => x.idle >= idleThreshold).length;
  const avgAdh = athletes.length
    ? Math.round(athletes.reduce((s, x) => s + x.adherence, 0) / athletes.length)
    : 0;

  const alerts = [];
  athletes.forEach((x) => {
    if (x.idle >= idleThreshold) {
      alerts.push({ key: x.id + "i", x, title: "بدون ثبت تمرین", text: `${fa(x.idle)} روز است فعالیتی ثبت نکرده`, remind: true });
    }
    if (settings.alert_weight && x.weight_delta != null && Math.abs(x.weight_delta) >= 2) {
      alerts.push({
        key: x.id + "w",
        x,
        title: "تغییر مهم وزن",
        text: `${x.weight_delta > 0 ? "+" : "−"}${fa(Math.abs(x.weight_delta), 1)} کیلوگرم در ماه اخیر`,
        info: true,
      });
    }
    if (settings.alert_pr && x.new_record && x.record) {
      alerts.push({ key: x.id + "p", x, title: "رکورد جدید", text: x.record, info: true });
    }
  });
  const visibleAlerts = alerts.filter((a) => !dismissed[a.key]);

  const visibleAthletes = athletes
    .filter((x) => filter === "همه" || x.category === filter)
    .sort((a, b) => b.adherence - a.adherence);

  return (
    <main className="page">
      <h1>ورزشکاران من</h1>

      <section className="stats4">
        <div className="stat"><strong>{fa(athletes.length)}</strong><span>کل ورزشکاران</span></div>
        <div className="stat"><strong>{fa(activeToday)}</strong><span>فعال امروز</span></div>
        <div className="stat"><strong>{fa(needAttn)}</strong><span>نیازمند توجه</span></div>
        <div className="stat"><strong>{fa(avgAdh)}٪</strong><span>میانگین پایبندی</span></div>
      </section>

      {/* Incoming Coaching Requests */}
      <section className="card" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
        <div className="row-head" style={{ marginBottom: 0 }}>
          <h2>درخواست‌های همکاری <span className="badge">{fa(incoming.length)}</span></h2>
        </div>
        {!incoming.length ? (
          <p className="sx-note">درخواست جدیدی وجود ندارد.</p>
        ) : (
          incoming.map((q) => (
            <div key={q.id} className="sx-row nohover">
              <div className="sx-av">{q.athlete_name[0]}</div>
              <div className="sx-rowbody">
                <strong>{q.athlete_name}</strong>
                <span>{[q.city, q.is_switch ? "درخواست جایگزینی مربی" : ""].filter(Boolean).join(" · ")}</span>
              </div>
              <button type="button" className="sx-mini primary" onClick={() => handleRequest(q.id, "accept")}>قبول</button>
              <button type="button" className="sx-mini" onClick={() => handleRequest(q.id, "reject")}>رد</button>
            </div>
          ))
        )}
      </section>

      {/* Competitive Leagues Summary */}
      {leaguesData && (
        <section className="card" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
          <div className="row-head" style={{ marginBottom: 0 }}>
            <h2 style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <img className="sx-ic" src="/icons/trophy.svg" alt="" />
              <span>لیگ‌های رقابتی</span>
            </h2>
            <span className="muted">امتیاز ورزشکاران شما</span>
          </div>
          {leaguesData.categories.map((cat) => {
            const tb = [...(leaguesData.leagues[cat] || [])].sort((a, b) => b.xp - a.xp);
            const mine = tb.filter((r) => r.is_my_athlete);
            const best = mine[0];
            const bestRank = best ? tb.findIndex((r) => r.id === best.id) + 1 : null;
            return (
              <div
                key={cat}
                className="sx-row nohover"
                role="button"
                tabIndex={0}
                onClick={() => onPushSheet({ key: "leagues", title: "لیگ‌های رقابتی", initialCat: cat })}
              >
                <div className="sx-rowbody">
                  <strong>لیگ {cat}</strong>
                  <span>
                    {mine.length
                      ? `${fa(mine.length)} ورزشکار شما · بهترین: ${best.name} (رتبه‌ی ${fa(bestRank)})`
                      : "ورزشکاری از شما در این لیگ نیست"}
                  </span>
                </div>
                <span className="sx-chip">{fa(tb.length)} نفر</span>
              </div>
            );
          })}
          <button
            type="button"
            className="sx-btn wide"
            onClick={() => onPushSheet({ key: "leagues", title: "لیگ‌های رقابتی" })}
          >
            مشاهده‌ی جدول لیگ‌ها
          </button>
        </section>
      )}

      {/* Alerts */}
      <section className="card">
        <div className="row-head">
          <h2>هشدارها <span className="badge">{fa(visibleAlerts.length)}</span></h2>
          <button type="button" className="link" onClick={onGoSettings}>تنظیم اعلان‌ها</button>
        </div>
        <div className="alerts">
          {!visibleAlerts.length && <p className="empty">هشدار جدیدی وجود ندارد.</p>}
          {visibleAlerts.map((a) => (
            <div key={a.key} className={"alert" + (a.info ? " info" : "")}>
              <div className="alert-text">
                <strong>{a.x.name} · {a.title}</strong>
                <span>{a.text}</span>
              </div>
              {a.remind && (
                <button
                  type="button"
                  className="btn"
                  disabled={settings.auto_remind || !!reminded[a.key]}
                  onClick={() => sendReminder(a)}
                >
                  {settings.auto_remind || reminded[a.key] ? "ارسال شد" : "یادآوری"}
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDismissed((p) => ({ ...p, [a.key]: true }))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Athletes List */}
      <section className="card">
        <div className="row-head">
          <h2>پیشرفت ورزشکاران</h2>
          <span className="muted">پایبندی به برنامه</span>
        </div>
        <div className="chips">
          <button
            type="button"
            className={"chip" + (filter === "همه" ? " on" : "")}
            onClick={() => setFilter("همه")}
          >
            همه
          </button>
          {CATS.map((c) => (
            <button
              key={c}
              type="button"
              className={"chip" + (filter === c ? " on" : "")}
              onClick={() => {
                if (!isPremium) onOpenPremium("دسته‌بندی ورزشکاران");
                else setFilter(c);
              }}
            >
              {isPremium ? c : `🔒 ${c}`}
            </button>
          ))}
        </div>

        <div className="athletes">
          {!visibleAthletes.length && <p className="empty">ورزشکاری در این دسته نیست.</p>}
          {visibleAthletes.map((x) => {
            const det = detailsMap[x.id];
            return (
              <details
                key={x.id}
                className="ath"
                onToggle={(e) => {
                  if (e.currentTarget.open) loadDetail(x.id);
                }}
              >
                <summary>
                  <div className="ath-top">
                    <span className={"dot" + (x.idle >= idleThreshold ? " idle" : "")} />
                    <strong>{x.name}</strong>
                    <span className="cat-tag">{x.category || "بدون دسته"}</span>
                    <button
                      type="button"
                      className="icon-btn msg-btn"
                      title="پیام شخصی"
                      onClick={(ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        onStartChat(x.id);
                      }}
                    >
                      <img className="sx-ic" src="/icons/message.svg" alt="پیام" />
                    </button>
                  </div>
                  <span className="pct">{fa(x.adherence)}٪</span>
                  <div className="bar"><i style={{ width: x.adherence + "%" }} /></div>
                </summary>

                <div className="ath-body">
                  <div><small>جلسات این ماه</small><strong>{fa(x.sessions_month)}</strong></div>
                  <div><small>آخرین فعالیت</small><strong>{x.idle === 0 ? "امروز" : `${fa(x.idle)} روز پیش`}</strong></div>
                  <div>
                    <small>تغییر وزن (ماه)</small>
                    <strong>
                      {x.weight_delta == null
                        ? "—"
                        : `${x.weight_delta > 0 ? "+" : x.weight_delta < 0 ? "−" : ""}${fa(Math.abs(x.weight_delta), 1)} کیلوگرم`}
                    </strong>
                  </div>
                  <div><small>بهترین رکورد</small><strong>{x.record || "—"}</strong></div>

                  {isPremium && (
                    <div className="cat-edit">
                      <small>دسته‌بندی شاگرد</small>
                      <select value={x.category || ""} onChange={(e) => changeCategory(x.id, e.target.value)}>
                        <option value="">بدون دسته</option>
                        {CATS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  )}

                  {isPremium && det && (
                    <div className="ath-detail">
                      {det.loading && <p className="muted">در حال بارگذاری عملکرد…</p>}
                      {det.error && <p className="muted">خطا در دریافت عملکرد ورزشکار.</p>}
                      {!det.loading && !det.error && (
                        <>
                          <p className="muted">
                            {[...(det.programs || []), ...(det.diets || [])]
                              .map((p) => `${p.name} (${fa(p.weeks)} هفته)`)
                              .join(" · ") || "برنامه‌ای برای این ورزشکار ارسال نشده."}
                          </p>
                          {(det.records || []).length > 0 && (
                            <small>
                              رکوردها: {det.records.slice(0, 3).map((r) => `${r.exercise_name} ${fa(r.weight, 1)}kg`).join(" · ")}
                            </small>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  <div className="go">
                    <button type="button" className="btn ghost" onClick={() => onStartChat(x.id)}>پیام</button>
                    <button type="button" className="btn ghost" onClick={onGoPrograms}>ارسال برنامه</button>
                    <button type="button" className="btn ghost" style={{ color: "var(--red)" }} onClick={() => removeAthlete(x)}>
                      حذف ورزشکار
                    </button>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </section>

      {/* Add Athlete Form */}
      <form className="card" onSubmit={addAthlete}>
        <h2>افزودن ورزشکار</h2>
        <div className="form-row" style={{ marginTop: "0.6rem" }}>
          <label className="field">
            ایمیل ورزشکار
            <input
              type="email"
              required
              placeholder="ورزشکار باید قبلاً ثبت‌نام کرده باشد"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </label>
          {isPremium && (
            <label className="field">
              دسته
              <select value={newCat} onChange={(e) => setNewCat(e.target.value)}>
                <option value="">بدون دسته</option>
                {CATS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
          <button type="submit" className="btn">افزودن</button>
        </div>
      </form>
    </main>
  );
}

// ── Coach Programs Tab ────────────────────────────────────────────────────────

function CoachProgramsTab({ isPremium, onOpenPremium, notify }) {
  const [tab, setTab] = useState("tplPanel"); // tplPanel | calPanel
  const [plans, setPlans] = useState([]);
  const [athletes, setAthletes] = useState([]);
  const [schedule, setSchedule] = useState([]);

  // New program form
  const [tplName, setTplName] = useState("");
  const [tplType, setTplType] = useState("تمرینی");
  const [tplWeeks, setTplWeeks] = useState(4);

  // Calendar form
  const [calDay, setCalDay] = useState(todayIdx);
  const [calTpl, setCalTpl] = useState("");
  const [calTarget, setCalTarget] = useState("همه‌ی ورزشکاران");

  // Content editor dialog
  const [contentPlan, setContentPlan] = useState(null);
  const [contentItems, setContentItems] = useState([]);
  const [cForm, setCForm] = useState({ name: "", day: 0, sets: "", rest: "", time: "", kcal: "", items: "", alt: "" });

  // Send dialog
  const [sendState, setSendState] = useState(null); // { plan, bulk, selectedIds: Set }

  async function loadAll() {
    const [wRes, dRes, aRes, sRes] = await Promise.all([
      apiFetch("/workouts/programs"),
      apiFetch("/diet/plans"),
      apiFetch("/coach/athletes"),
      isPremium ? apiFetch("/coach/schedule") : Promise.resolve(null),
    ]);
    const list = [];
    if (wRes && wRes.ok) {
      (wRes.data.programs || []).forEach((p) => list.push({ ...p, _kind: "workout", type: p.type || "تمرینی" }));
    }
    if (dRes && dRes.ok) {
      (dRes.data.plans || []).forEach((p) => list.push({ ...p, _kind: "diet", type: "غذایی" }));
    }
    setPlans(list);
    if (list.length && !calTpl) setCalTpl(`${list[0]._kind}:${list[0].id}`);
    if (aRes && aRes.ok) setAthletes(aRes.data.athletes || []);
    if (sRes && sRes.ok) setSchedule(sRes.data.schedule || []);
  }

  useEffect(() => {
    loadAll();
  }, [isPremium]);

  async function createPlan(e) {
    e.preventDefault();
    if (!tplName.trim()) return;
    const isDiet = tplType === "غذایی";
    const res = await apiFetch(isDiet ? "/diet/plans" : "/workouts/programs", {
      method: "POST",
      body: JSON.stringify(isDiet ? { name: tplName.trim(), weeks: +tplWeeks || 4 } : { name: tplName.trim(), type: tplType, weeks: +tplWeeks || 4 }),
    });
    if (res && res.ok) {
      setTplName("");
      notify("برنامه ساخته شد");
      loadAll();
    } else {
      notify(res?.data?.error || "خطا در ساخت برنامه");
    }
  }

  async function copyPlan(p) {
    const path = p._kind === "diet" ? `/diet/plans/${p.id}/copy` : `/workouts/programs/${p.id}/copy`;
    const res = await apiFetch(path, { method: "POST", body: JSON.stringify({}) });
    if (res && res.ok) {
      notify("نسخه‌ی کپی ساخته شد");
      loadAll();
    } else {
      notify(res?.data?.error || "خطا در کپی");
    }
  }

  async function renamePlan(p) {
    const n = window.prompt("نام جدید برنامه:", p.name);
    if (!n || !n.trim() || n.trim() === p.name) return;
    const path = p._kind === "diet" ? `/diet/plans/${p.id}` : `/workouts/programs/${p.id}`;
    const res = await apiFetch(path, { method: "PATCH", body: JSON.stringify({ name: n.trim() }) });
    if (res && res.ok) {
      notify("نام برنامه تغییر کرد");
      loadAll();
    }
  }

  async function deletePlan(p) {
    if (!window.confirm(`آیا می‌خواهید برنامه «${p.name}» را حذف کنید؟`)) return;
    const path = p._kind === "diet" ? `/diet/plans/${p.id}` : `/workouts/programs/${p.id}`;
    const res = await apiFetch(path, { method: "DELETE" });
    if (res && res.ok) {
      notify("برنامه حذف شد");
      loadAll();
    }
  }

  async function openContent(p) {
    setContentPlan(p);
    const path = p._kind === "diet" ? `/diet/plans/${p.id}/meals` : `/workouts/programs/${p.id}/exercises`;
    const res = await apiFetch(path);
    setContentItems((res && res.ok && (res.data.meals || res.data.exercises)) || []);
  }

  async function addContentItem(e) {
    e.preventDefault();
    if (!contentPlan || !cForm.name.trim()) return;
    const isDiet = contentPlan._kind === "diet";
    const path = isDiet ? `/diet/plans/${contentPlan.id}/meals` : `/workouts/programs/${contentPlan.id}/exercises`;
    const body = isDiet
      ? {
          name: cForm.name.trim(),
          time: cForm.time.trim(),
          items: cForm.items.trim(),
          kcal: cForm.kcal === "" ? null : +cForm.kcal,
          alt: cForm.alt.trim(),
        }
      : {
          name: cForm.name.trim(),
          sets: cForm.sets.trim(),
          rest: cForm.rest.trim(),
          day_index: +cForm.day,
          day_name: DAY_NAMES[+cForm.day],
        };
    const res = await apiFetch(path, { method: "POST", body: JSON.stringify(body) });
    if (res && res.ok) {
      setCForm({ name: "", day: cForm.day, sets: "", rest: "", time: "", kcal: "", items: "", alt: "" });
      notify(isDiet ? "وعده اضافه شد" : "حرکت اضافه شد");
      openContent(contentPlan);
    } else {
      notify(res?.data?.error || "خطا در افزودن");
    }
  }

  async function deleteContentItem(itemId) {
    if (!contentPlan) return;
    const path =
      contentPlan._kind === "diet"
        ? `/diet/plans/${contentPlan.id}/meals/${itemId}`
        : `/workouts/programs/${contentPlan.id}/exercises/${itemId}`;
    const res = await apiFetch(path, { method: "DELETE" });
    if (res && res.ok) openContent(contentPlan);
  }

  function openSendModal(p, bulk) {
    const initial = new Set(!bulk && athletes.length ? [String(athletes[0].id)] : []);
    setSendState({ plan: p, bulk, selected: initial });
  }

  async function submitSend() {
    if (!sendState || !sendState.selected.size) return notify("حداقل یک ورزشکار انتخاب کنید");
    const path =
      sendState.plan._kind === "diet"
        ? `/diet/plans/${sendState.plan.id}/assign`
        : `/workouts/programs/${sendState.plan.id}/assign`;
    let ok = 0;
    for (const id of sendState.selected) {
      const res = await apiFetch(path, { method: "POST", body: JSON.stringify({ athlete_id: id }) });
      if (res && res.ok) ok += 1;
    }
    setSendState(null);
    notify(ok ? `برنامه برای ${fa(ok)} ورزشکار ارسال شد` : "خطا در ارسال برنامه");
    loadAll();
  }

  async function addToCalendar(e) {
    e.preventDefault();
    const [kind, id] = String(calTpl || "").split(":");
    if (!id) return notify("اول یک برنامه بسازید");
    const res = await apiFetch("/coach/schedule", {
      method: "POST",
      body: JSON.stringify({ day_index: +calDay, plan_kind: kind, plan_id: +id, target: calTarget }),
    });
    if (res && res.ok) {
      notify("به تقویم اضافه شد");
      loadAll();
    }
  }

  async function removeSchedule(id) {
    const res = await apiFetch(`/coach/schedule/${id}`, { method: "DELETE" });
    if (res && res.ok) loadAll();
  }

  const findPlanName = (kind, id) => {
    const t = plans.find((x) => x._kind === kind && String(x.id) === String(id));
    return t ? t.name : "(حذف‌شده)";
  };

  return (
    <main className="page">
      <h1>مدیریت برنامه‌ها</h1>

      <div className="tabs">
        <button
          type="button"
          className={"tab" + (tab === "tplPanel" ? " active" : "")}
          onClick={() => setTab("tplPanel")}
        >
          برنامه‌ها
        </button>
        <button
          type="button"
          className={"tab" + (tab === "calPanel" ? " active" : "")}
          onClick={() => {
            if (!isPremium) onOpenPremium("تقویم تمرینی");
            else setTab("calPanel");
          }}
        >
          {isPremium ? "تقویم تمرینی" : "🔒 تقویم تمرینی"}
        </button>
      </div>

      {tab === "tplPanel" && (
        <>
          <div className="list">
            {!plans.length && <p className="empty">هنوز برنامه‌ای تعریف نکرده‌اید.</p>}
            {plans.map((p) => (
              <article key={`${p._kind}-${p.id}`} className="card tpl">
                <div className="tpl-top">
                  <h3>{p.name}</h3>
                  <span className={"type" + (p._kind === "diet" ? " food" : "")}>
                    {p._kind === "diet" ? "غذایی" : p.type || "تمرینی"}
                  </span>
                </div>
                <div className="tpl-meta">
                  <span className="muted">{fa(p.weeks)} هفته</span>
                  <span className="muted">ارسال‌شده به {fa(p.sent_count || 0)} ورزشکار</span>
                </div>
                <div className="tpl-actions">
                  <button type="button" className="btn ghost" onClick={() => openContent(p)}>محتوا</button>
                  <button type="button" className="btn" onClick={() => openSendModal(p, false)}>ارسال به ورزشکار</button>
                  {isPremium ? (
                    <>
                      <button type="button" className="btn ghost" onClick={() => openSendModal(p, true)}>ارسال گروهی</button>
                      <button type="button" className="btn ghost" onClick={() => copyPlan(p)}>کپی</button>
                      <button type="button" className="btn ghost" onClick={() => renamePlan(p)}>شخصی‌سازی نام</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="lock-mini" onClick={() => onOpenPremium("ارسال گروهی برنامه")}>🔒 ارسال گروهی</button>
                      <button type="button" className="lock-mini" onClick={() => onOpenPremium("کپی و شخصی‌سازی برنامه")}>🔒 کپی و شخصی‌سازی</button>
                    </>
                  )}
                  <button type="button" className="btn ghost" onClick={() => deletePlan(p)}>حذف</button>
                </div>
              </article>
            ))}
          </div>

          <form className="card" onSubmit={createPlan}>
            <h2>تعریف برنامه‌ی جدید</h2>
            <div className="form-row" style={{ marginTop: "0.6rem" }}>
              <label className="field">نام برنامه<input required value={tplName} onChange={(e) => setTplName(e.target.value)} /></label>
              <label className="field">
                نوع
                <select value={tplType} onChange={(e) => setTplType(e.target.value)}>
                  <option>تمرینی</option>
                  <option>غذایی</option>
                </select>
              </label>
              <label className="field">مدت (هفته)<input type="number" min="1" max="52" value={tplWeeks} onChange={(e) => setTplWeeks(e.target.value)} /></label>
              <button type="submit" className="btn">ساخت</button>
            </div>
          </form>
        </>
      )}

      {tab === "calPanel" && isPremium && (
        <>
          <div className="list">
            {DAY_NAMES.map((d, i) => {
              const items = schedule.filter((s) => s.day_index === i);
              return (
                <div key={i} className={"card day-card-cal" + (i === todayIdx ? " today" : "")}>
                  <div className="day-name">
                    {d}
                    {i === todayIdx && <small>امروز</small>}
                  </div>
                  <div className="slots">
                    {!items.length && <span className="muted">برنامه‌ای ثبت نشده</span>}
                    {items.map((s) => (
                      <span key={s.id} className="slot">
                        <span>{findPlanName(s.plan_kind, s.plan_id)}</span>
                        {s.target && <small>{s.target}</small>}
                        <button type="button" className="icon-btn" onClick={() => removeSchedule(s.id)}>✕</button>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <form className="card" onSubmit={addToCalendar}>
            <h2>زمان‌بندی برنامه</h2>
            <div className="form-row" style={{ marginTop: "0.6rem" }}>
              <label className="field">
                روز
                <select value={calDay} onChange={(e) => setCalDay(e.target.value)}>
                  {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                </select>
              </label>
              <label className="field">
                برنامه
                <select value={calTpl} onChange={(e) => setCalTpl(e.target.value)}>
                  {plans.map((p) => <option key={`${p._kind}:${p.id}`} value={`${p._kind}:${p.id}`}>{p.name}</option>)}
                </select>
              </label>
              <label className="field">
                برای
                <select value={calTarget} onChange={(e) => setCalTarget(e.target.value)}>
                  {["همه‌ی ورزشکاران", ...CATS.map((c) => "دسته‌ی " + c), ...athletes.map((a) => a.name)].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className="btn">افزودن</button>
            </div>
          </form>
        </>
      )}

      {/* Send Modal */}
      {sendState && (
        <div className="modal-backdrop" onClick={() => setSendState(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2>ارسال «{sendState.plan.name}»</h2>
            <p className="muted">{sendState.bulk ? "ورزشکاران مقصد را انتخاب کنید" : "ورزشکار مقصد را انتخاب کنید"}</p>
            {sendState.bulk && (
              <div className="chips">
                <button
                  type="button"
                  className="chip"
                  onClick={() => setSendState((s) => ({ ...s, selected: new Set(athletes.map((a) => String(a.id))) }))}
                >
                  همه
                </button>
                {CATS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="chip"
                    onClick={() =>
                      setSendState((s) => ({
                        ...s,
                        selected: new Set(athletes.filter((a) => a.category === c).map((a) => String(a.id))),
                      }))
                    }
                  >
                    {c}
                  </button>
                ))}
                <button
                  type="button"
                  className="chip"
                  onClick={() => setSendState((s) => ({ ...s, selected: new Set() }))}
                >
                  هیچ‌کدام
                </button>
              </div>
            )}
            <div className="checks">
              {!athletes.length && <p className="muted">هنوز ورزشکاری ندارید.</p>}
              {athletes.map((a) => {
                const sid = String(a.id);
                const checked = sendState.selected.has(sid);
                return (
                  <label key={a.id} className="check-row">
                    <input
                      type={sendState.bulk ? "checkbox" : "radio"}
                      name="sendTarget"
                      checked={checked}
                      onChange={() => {
                        setSendState((s) => {
                          if (!s.bulk) return { ...s, selected: new Set([sid]) };
                          const next = new Set(s.selected);
                          if (next.has(sid)) next.delete(sid);
                          else next.add(sid);
                          return { ...s, selected: next };
                        });
                      }}
                    />
                    <span>{a.name}</span>
                    {sendState.bulk && <small>{a.category || "بدون دسته"}</small>}
                  </label>
                );
              })}
            </div>
            <div className="pm-actions">
              <button type="button" className="pm-buy" onClick={submitSend}>ارسال</button>
              <button type="button" className="pm-close" onClick={() => setSendState(null)}>انصراف</button>
            </div>
          </div>
        </div>
      )}

      {/* Content Editor Modal */}
      {contentPlan && (
        <div className="modal-backdrop" onClick={() => setContentPlan(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2>محتوای «{contentPlan.name}»</h2>
            <p className="muted">
              {contentPlan._kind === "diet" ? "وعده‌های برنامه‌ی غذایی را مدیریت کنید" : "حرکات برنامه‌ی تمرینی را مدیریت کنید"}
            </p>
            <div className="content-list">
              {!contentItems.length && (
                <p className="muted">{contentPlan._kind === "diet" ? "هنوز وعده‌ای اضافه نشده." : "هنوز حرکتی اضافه نشده."}</p>
              )}
              {contentItems.map((it) => (
                <div key={it.id} className="content-row">
                  <div className="content-text">
                    <strong>{it.name}{contentPlan._kind === "diet" && it.time ? ` · ${it.time}` : ""}</strong>
                    <small>
                      {contentPlan._kind === "diet"
                        ? `${it.items || "—"}${it.kcal != null ? ` · ${fa(it.kcal)} کیلوکالری` : ""}${it.alt ? ` · جایگزین: ${it.alt}` : ""}`
                        : `${it.sets || "—"}${it.rest ? ` · استراحت ${it.rest}` : ""} · ${it.day_name || DAY_NAMES[it.day_index] || ""}`}
                    </small>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => deleteContentItem(it.id)}>✕</button>
                </div>
              ))}
            </div>
            <form onSubmit={addContentItem} style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <div className="form-row">
                <label className="field grow">نام<input required value={cForm.name} onChange={(e) => setCForm({ ...cForm, name: e.target.value })} /></label>
                {contentPlan._kind !== "diet" && (
                  <label className="field">
                    روز
                    <select value={cForm.day} onChange={(e) => setCForm({ ...cForm, day: e.target.value })}>
                      {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {contentPlan._kind !== "diet" ? (
                <div className="form-row">
                  <label className="field">ست‌ها<input placeholder="مثلاً ۴ × ۱۰" value={cForm.sets} onChange={(e) => setCForm({ ...cForm, sets: e.target.value })} /></label>
                  <label className="field">استراحت<input placeholder="مثلاً ۹۰ ثانیه" value={cForm.rest} onChange={(e) => setCForm({ ...cForm, rest: e.target.value })} /></label>
                </div>
              ) : (
                <>
                  <div className="form-row">
                    <label className="field">ساعت<input placeholder="مثلاً ۸:۰۰" value={cForm.time} onChange={(e) => setCForm({ ...cForm, time: e.target.value })} /></label>
                    <label className="field">کالری<input type="number" min="0" value={cForm.kcal} onChange={(e) => setCForm({ ...cForm, kcal: e.target.value })} /></label>
                  </div>
                  <div className="form-row">
                    <label className="field grow">موارد<input placeholder="مثلاً سینه مرغ، برنج" value={cForm.items} onChange={(e) => setCForm({ ...cForm, items: e.target.value })} /></label>
                    <label className="field grow">جایگزین (اختیاری)<input value={cForm.alt} onChange={(e) => setCForm({ ...cForm, alt: e.target.value })} /></label>
                  </div>
                </>
              )}
              <div className="pm-actions">
                <button type="submit" className="pm-buy">افزودن</button>
                <button type="button" className="pm-close" onClick={() => setContentPlan(null)}>بستن</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

// ── Coach Chat Tab ────────────────────────────────────────────────────────────

function CoachChatTab({ isPremium, onOpenPremium, onPushSheet, openPeerId, clearOpenPeer, notify }) {
  const [tab, setTab] = useState(isPremium ? "priority" : "convs");
  const [convs, setConvs] = useState([]);
  const [forums, setForums] = useState([]);
  const [openThread, setOpenThread] = useState(null); // { kind: 'conv'|'forum', id }
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [newForumName, setNewForumName] = useState("");

  async function loadLists() {
    const [cRes, fRes] = await Promise.all([apiFetch("/chat/conversations"), apiFetch("/chat/forums")]);
    if (cRes && cRes.ok) setConvs(cRes.data.conversations || []);
    if (fRes && fRes.ok) setForums(fRes.data.forums || []);
  }

  async function loadThreadMessages(thr) {
    if (!thr) return;
    const path = thr.kind === "conv" ? `/chat/messages/${thr.id}` : `/chat/forums/${thr.id}/messages`;
    const res = await apiFetch(path);
    if (res && res.ok) setMsgs(res.data.messages || []);
  }

  useEffect(() => {
    loadLists();
    if (openPeerId) {
      const thr = { kind: "conv", id: openPeerId };
      setTab("convs");
      setOpenThread(thr);
      loadThreadMessages(thr);
      clearOpenPeer();
    }
  }, [openPeerId]);

  useEffect(() => {
    const id = setInterval(() => {
      loadLists();
      if (openThread) loadThreadMessages(openThread);
    }, 5000);
    return () => clearInterval(id);
  }, [openThread]);

  async function sendMsg(e) {
    e.preventDefault();
    if (!text.trim() || !openThread) return;
    const res =
      openThread.kind === "conv"
        ? await apiFetch("/chat/messages", {
            method: "POST",
            body: JSON.stringify({ receiver_id: openThread.id, text: text.trim() }),
          })
        : await apiFetch(`/chat/forums/${openThread.id}/messages`, {
            method: "POST",
            body: JSON.stringify({ text: text.trim() }),
          });
    if (res && res.ok) {
      setText("");
      await loadThreadMessages(openThread);
      await loadLists();
    } else {
      notify(res?.data?.error || "ارسال پیام ناموفق بود");
    }
  }

  async function createForum(e) {
    e.preventDefault();
    if (!newForumName.trim()) return;
    const res = await apiFetch("/chat/forums", {
      method: "POST",
      body: JSON.stringify({ name: newForumName.trim() }),
    });
    if (res && res.ok) {
      setNewForumName("");
      notify("تالار ایجاد شد");
      loadLists();
    } else {
      notify(res?.data?.error || "خطا در ساخت تالار");
    }
  }

  const pendingConvs = convs.filter((c) => c.pending_priority > 0);
  const currentPeer = openThread
    ? (openThread.kind === "forum" ? forums : convs).find((x) => x.id === openThread.id)
    : null;

  return (
    <main className="chat-page">
      {!openThread && (
        <div className="tabs">
          <button
            type="button"
            className={"tab" + (tab === "priority" ? " active" : "")}
            onClick={() => {
              if (!isPremium) onOpenPremium("صندوق پیام‌های اولویت‌دار");
              else setTab("priority");
            }}
          >
            {isPremium ? "اولویت‌دار" : "🔒 اولویت‌دار"}
            {pendingConvs.length > 0 && <span className="badge">{fa(pendingConvs.length)}</span>}
          </button>
          <button type="button" className={"tab" + (tab === "convs" ? " active" : "")} onClick={() => setTab("convs")}>
            گفت‌وگوها
          </button>
          <button type="button" className={"tab" + (tab === "forums" ? " active" : "")} onClick={() => setTab("forums")}>
            تالارها
          </button>
          <button type="button" className={"tab" + (tab === "search" ? " active" : "")} onClick={() => setTab("search")}>
            جست‌وجو
          </button>
        </div>
      )}

      {openThread ? (
        <section className="chat-body">
          <div className="peer">
            <button type="button" className="peer-back" onClick={() => setOpenThread(null)}>‹ بازگشت</button>
            <div
              className="peer-who"
              role="button"
              tabIndex={0}
              onClick={() =>
                openThread.kind === "forum"
                  ? onPushSheet({ key: "members", title: currentPeer?.name || "اعضا", forumId: openThread.id })
                  : onPushSheet({ key: "profile", title: currentPeer?.name || "پروفایل", userId: openThread.id })
              }
            >
              <div className="avatar">{(currentPeer?.name || "؟")[0]}</div>
              <h2 style={{ flex: 1 }}>{currentPeer?.name || "گفت‌وگو"}</h2>
            </div>
          </div>

          <div className="messages">
            {!msgs.length && <p className="empty">گفت‌وگو را شروع کنید.</p>}
            {msgs.map((m) => (
              <div
                key={m.id}
                className={"msg " + (m.mine ? "out" : "in") + (m.is_priority ? " priority" : "")}
              >
                {!m.mine && openThread.kind === "forum" && (
                  <span className="sender">
                    {m.sender_role === "coach" ? `${m.sender_name} · مربی` : m.sender_name}
                  </span>
                )}
                {m.text}
                <span className="time">{msgTime(m.created_at)}</span>
              </div>
            ))}
          </div>

          <form className="composer" onSubmit={sendMsg}>
            <input
              type="text"
              placeholder={openThread.kind === "forum" ? "پیام به تالار…" : "پاسخ به ورزشکار…"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="send-btn" aria-label="ارسال">➤</button>
          </form>
        </section>
      ) : (
        <section className="chat-body">
          {tab === "search" ? (
            <SearchBox
              onOpenProfile={(id) => onPushSheet({ key: "profile", title: "پروفایل", userId: id })}
              onStartChat={(id) => {
                const thr = { kind: "conv", id };
                setOpenThread(thr);
                loadThreadMessages(thr);
              }}
            />
          ) : (
            <div className="chat-list">
              {tab === "priority" && (
                <>
                  {!pendingConvs.length && <p className="empty">پیام اولویت‌دار بی‌پاسخی ندارید.</p>}
                  {pendingConvs.map((c) => (
                    <ConvButton
                      key={c.id}
                      c={c}
                      onClick={() => {
                        const thr = { kind: "conv", id: c.id };
                        setOpenThread(thr);
                        loadThreadMessages(thr);
                      }}
                    />
                  ))}
                </>
              )}

              {tab === "convs" && (
                <>
                  {!convs.length && <p className="empty">هنوز ورزشکاری به شما متصل نیست.</p>}
                  {convs.map((c) => (
                    <ConvButton
                      key={c.id}
                      c={c}
                      onClick={() => {
                        const thr = { kind: "conv", id: c.id };
                        setOpenThread(thr);
                        loadThreadMessages(thr);
                      }}
                    />
                  ))}
                </>
              )}

              {tab === "forums" && (
                <>
                  <form className="card" onSubmit={createForum}>
                    <div className="form-row">
                      <label className="field">
                        تالار جدید
                        <input required placeholder="نام تالار" value={newForumName} onChange={(e) => setNewForumName(e.target.value)} />
                      </label>
                      <button type="submit" className="btn">ایجاد</button>
                    </div>
                  </form>
                  {!forums.length && <p className="empty">هنوز تالاری نساخته‌اید.</p>}
                  {forums.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="conv"
                      onClick={() => {
                        const thr = { kind: "forum", id: f.id };
                        setOpenThread(thr);
                        loadThreadMessages(thr);
                      }}
                    >
                      <div className="avatar group">{f.name[0]}</div>
                      <div className="conv-body">
                        <strong>{f.name}</strong>
                        <span>{fa(f.members)} عضو · {f.last_text || "هنوز پیامی نیست"}</span>
                      </div>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function ConvButton({ c, onClick }) {
  const prio = c.pending_priority > 0;
  return (
    <button type="button" className={"conv" + (prio ? " prio" : "")} onClick={onClick}>
      <div className="avatar">{c.name[0]}</div>
      <div className="conv-body">
        <strong>{c.name}</strong>
        <span>{(c.last_text || "هنوز پیامی نیست") + (c.unread > 0 ? ` · ${fa(c.unread)} جدید` : "")}</span>
      </div>
      {prio && <span className="star">★</span>}
    </button>
  );
}

// ── Coach Profile Tab ─────────────────────────────────────────────────────────

function CoachProfileTab({ user, isPremium, onUserUpdated, onLogout, onOpenPremium, onPushSheet, cartCount, notify }) {
  const [coachUser, setCoachUser] = useState({});
  const [coachProfile, setCoachProfile] = useState({});
  const [athCount, setAthCount] = useState(0);
  const [honors, setHonors] = useState([]);
  const [products, setProducts] = useState([]);
  const [settings, setSettings] = useState({ idle_days: 3, auto_remind: false, alert_weight: false, alert_pr: false, priority_inbox: false });

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ first: "", last: "", years: "", city: "", country: "", history: "" });
  const [hTitle, setHTitle] = useState("");
  const [hDetail, setHDetail] = useState("");
  const [pName, setPName] = useState("");
  const [pPrice, setPPrice] = useState("");

  async function loadAll() {
    const [pRes, stRes, storeRes] = await Promise.all([
      apiFetch("/profile"),
      apiFetch("/profile/stats/coach"),
      apiFetch(`/social/store/${user.id}`),
    ]);
    if (pRes && pRes.ok) {
      setCoachUser(pRes.data.user || {});
      setCoachProfile(pRes.data.profile || {});
      setForm({
        first: pRes.data.user?.first_name || "",
        last: pRes.data.user?.last_name || "",
        years: pRes.data.profile?.experience_years ?? "",
        city: pRes.data.user?.city || "",
        country: pRes.data.user?.country || "",
        history: pRes.data.profile?.certifications || "",
      });
    }
    if (stRes && stRes.ok) setAthCount(stRes.data.athlete_count || 0);
    if (storeRes && storeRes.ok) setProducts(storeRes.data.store?.products || []);

    if (isPremium) {
      const [hRes, sRes] = await Promise.all([apiFetch("/coach/honors"), apiFetch("/coach/settings")]);
      if (hRes && hRes.ok) setHonors(hRes.data.honors || []);
      if (sRes && sRes.ok && sRes.data.settings) setSettings(sRes.data.settings);
    }
  }

  useEffect(() => {
    loadAll();
  }, [isPremium, user.id]);

  async function toggleEdit() {
    if (!editing) return setEditing(true);
    const body = {
      first_name: form.first.trim() || undefined,
      last_name: form.last.trim() || undefined,
      city: form.city.trim() || undefined,
      country: form.country.trim() || undefined,
      experience_years: parseFloat(form.years) || undefined,
      certifications: form.history.trim() || undefined,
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

  async function addHonor(e) {
    e.preventDefault();
    if (!hTitle.trim()) return;
    const res = await apiFetch("/coach/honors", {
      method: "POST",
      body: JSON.stringify({ title: hTitle.trim(), detail: hDetail.trim() }),
    });
    if (res && res.ok) {
      setHTitle("");
      setHDetail("");
      notify("افتخار ثبت شد");
      loadAll();
    }
  }

  async function deleteHonor(id) {
    const res = await apiFetch(`/coach/honors/${id}`, { method: "DELETE" });
    if (res && res.ok) loadAll();
  }

  async function addProduct(e) {
    e.preventDefault();
    if (!pName.trim() || pPrice === "") return;
    const res = await apiFetch("/social/store/products", {
      method: "POST",
      body: JSON.stringify({ name: pName.trim(), price: +pPrice }),
    });
    if (res && res.ok) {
      setPName("");
      setPPrice("");
      notify("محصول ثبت شد");
      loadAll();
    }
  }

  async function deleteProduct(id) {
    const res = await apiFetch(`/social/store/products/${id}`, { method: "DELETE" });
    if (res && res.ok) loadAll();
  }

  async function patchSetting(patch) {
    setSettings((s) => ({ ...s, ...patch }));
    const res = await apiFetch("/coach/settings", { method: "PATCH", body: JSON.stringify(patch) });
    if (res && res.ok) notify("تنظیمات ذخیره شد");
  }

  return (
    <main className="page">
      <section className="card head">
        <div className="avatar big">{(coachUser.first_name || "؟")[0]}</div>
        <div className="head-info">
          <h1>{`${coachUser.first_name || ""} ${coachUser.last_name || ""}`.trim() || "—"}</h1>
          <p className="muted">{`${coachUser.city || "—"}، ${coachUser.country || "—"}`}</p>
          <p className="muted">{coachProfile.certifications || "—"}</p>
        </div>
        {isPremium ? (
          <span className="tag">Premium · مربی</span>
        ) : (
          <button type="button" className="tag upgrade" onClick={() => onOpenPremium("upgrade")}>
            ارتقا به Premium
          </button>
        )}
        <button
          type="button"
          className="store-btn"
          title="مشاهده‌ی فروشگاه من"
          onClick={() => onPushSheet({ key: "store", title: `فروشگاه ${coachUser.first_name || ""}`, coachId: user.id })}
        >
          <img className="sx-ic" src="/icons/store.svg" alt="فروشگاه" />
        </button>
      </section>

      <section className="stats4 three">
        <div className="stat"><strong>{fa(athCount)}</strong><span>ورزشکار</span></div>
        <div className="stat"><strong>{fa(coachProfile.experience_years || 0)}</strong><span>سال سابقه</span></div>
        <div className="stat"><strong>{fa(products.length)}</strong><span>محصول فروشگاه</span></div>
      </section>

      {isPremium && (
        <section className="card">
          <h2>مدال‌ها و افتخارات</h2>
          <ul className="medals" style={{ marginBottom: "0.8rem" }}>
            {!honors.length && <li>هنوز افتخاری ثبت نشده است.</li>}
            {honors.map((h) => (
              <li key={h.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <strong style={{ display: "block" }}>{h.title}</strong>
                  {h.detail && <small>{h.detail}</small>}
                </div>
                <button type="button" className="icon-btn" onClick={() => deleteHonor(h.id)}>✕</button>
              </li>
            ))}
          </ul>
          <form className="form-row" onSubmit={addHonor}>
            <label className="field">عنوان<input required placeholder="مثلاً مربی برتر استان" value={hTitle} onChange={(e) => setHTitle(e.target.value)} /></label>
            <label className="field">توضیح<input placeholder="اختیاری" value={hDetail} onChange={(e) => setHDetail(e.target.value)} /></label>
            <button type="submit" className="btn">افزودن</button>
          </form>
        </section>
      )}

      <form className={"card" + (editing ? " editing" : "")}>
        <div className="row-head">
          <h2>اطلاعات شخصی</h2>
          <button type="button" className="btn" onClick={toggleEdit}>{editing ? "ذخیره" : "ویرایش"}</button>
        </div>
        <div className="fields">
          <label className="field">نام<input disabled={!editing} value={form.first} onChange={(e) => setForm({ ...form, first: e.target.value })} /></label>
          <label className="field">نام خانوادگی<input disabled={!editing} value={form.last} onChange={(e) => setForm({ ...form, last: e.target.value })} /></label>
          <label className="field">سال سابقه<input type="number" disabled={!editing} value={form.years} onChange={(e) => setForm({ ...form, years: e.target.value })} /></label>
          <label className="field">شهر<input disabled={!editing} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
          <label className="field">کشور<input disabled={!editing} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></label>
          <label className="field wide">سابقه‌ی ورزشی و مربیگری<input disabled={!editing} value={form.history} onChange={(e) => setForm({ ...form, history: e.target.value })} /></label>
        </div>
      </form>

      <section className="card toggle-row">
        <div>
          <strong>سبد خرید</strong>
          <p className="muted">محصولات انتخاب‌شده از فروشگاه مربی‌ها</p>
        </div>
        <button type="button" className="btn" onClick={() => onPushSheet({ key: "cart", title: "سبد خرید" })}>
          مشاهده{cartCount > 0 && <span className="sx-count">{fa(cartCount)}</span>}
        </button>
      </section>

      {isPremium ? (
        <>
          <section className="card">
            <div className="row-head">
              <h2>فروشگاه مربی</h2>
              <span className="muted">فروشگاه اختصاصی</span>
            </div>
            <div className="products">
              {!products.length && <p className="empty">هنوز محصولی ثبت نشده.</p>}
              {products.map((p) => (
                <div key={p.id} className="product">
                  <strong>{p.name}</strong>
                  <span className="price">{fmtPrice(p.price)}</span>
                  <button type="button" className="icon-btn" onClick={() => deleteProduct(p.id)}>✕</button>
                </div>
              ))}
            </div>
            <form className="form-row" onSubmit={addProduct}>
              <label className="field">نام محصول<input required value={pName} onChange={(e) => setPName(e.target.value)} /></label>
              <label className="field">قیمت (تومان)<input type="number" min="0" step="1000" required value={pPrice} onChange={(e) => setPPrice(e.target.value)} /></label>
              <button type="submit" className="btn">ثبت محصول</button>
            </form>
          </section>

          <section className="card">
            <h2>اعلان‌ها و یادآوری</h2>
            <div className="set-row">
              <div><strong>یادآوری خودکار</strong><p className="muted">ارسال پیام به ورزشکاری که تمرین ثبت نکرده</p></div>
              <label className="switch"><input type="checkbox" checked={!!settings.auto_remind} onChange={(e) => patchSetting({ auto_remind: e.target.checked })} /><span /></label>
            </div>
            <div className="set-row">
              <div><strong>بعد از چند روز بدون تمرین؟</strong></div>
              <select value={settings.idle_days} onChange={(e) => patchSetting({ idle_days: +e.target.value })}>
                {[...new Set([2, 3, 5, 7, settings.idle_days])].sort((a, b) => a - b).map((d) => (
                  <option key={d} value={d}>{fa(d)} روز</option>
                ))}
              </select>
            </div>
            <div className="set-row">
              <div><strong>تغییر مهم وزن</strong><p className="muted">اعلان وقتی وزن ورزشکار تغییر قابل‌توجه دارد</p></div>
              <label className="switch"><input type="checkbox" checked={!!settings.alert_weight} onChange={(e) => patchSetting({ alert_weight: e.target.checked })} /><span /></label>
            </div>
            <div className="set-row">
              <div><strong>رکورد جدید</strong><p className="muted">اعلان ثبت رکورد شخصی ورزشکار</p></div>
              <label className="switch"><input type="checkbox" checked={!!settings.alert_pr} onChange={(e) => patchSetting({ alert_pr: e.target.checked })} /><span /></label>
            </div>
            <div className="set-row">
              <div><strong>پیام اولویت‌دار</strong><p className="muted">اعلان فوری برای پیام‌های Priority</p></div>
              <label className="switch"><input type="checkbox" checked={!!settings.priority_inbox} onChange={(e) => patchSetting({ priority_inbox: e.target.checked })} /><span /></label>
            </div>
          </section>
        </>
      ) : (
        <button type="button" className="lock-card" onClick={() => onOpenPremium("فروشگاه اختصاصی، افتخارات و اعلان‌های پیشرفته")}>
          <span className="lock-ico">🔒</span>
          <span>
            <strong>فروشگاه، افتخارات و تنظیمات اعلان</strong>
            <small>فروشگاه اختصاصی مربی، ثبت مدال‌ها و یادآوری خودکار</small>
          </span>
          <span className="pro">Premium</span>
        </button>
      )}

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
