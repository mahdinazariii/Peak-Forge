import { useEffect, useState } from "react";
import { apiFetch, DAY_NAMES, fa, fmtPrice } from "../api";

export default function SheetModal({
  stack,
  me,
  cart,
  cartCount,
  cartTotal,
  onAddToCart,
  onSetCartQty,
  onRemoveFromCart,
  onClearCart,
  onPush,
  onReplace,
  onPop,
  onCloseAll,
  onStartChat,
  onSelectExerciseDay,
  onRequestsChanged,
  notify,
}) {
  const top = stack[stack.length - 1];
  if (!top) return null;

  return (
    <div className="sx-sheet" role="dialog" aria-modal="true">
      <header className="sx-bar">
        <button type="button" className="sx-back" onClick={onPop}>
          ‹ بازگشت
        </button>
        <h2 className="sx-title">{top.title}</h2>
        <button
          type="button"
          className="sx-cartbtn"
          aria-label="سبد خرید"
          onClick={() => {
            if (top.key !== "cart") onPush({ key: "cart", title: "سبد خرید" });
          }}
        >
          <img className="sx-ic" src="/icons/cart.svg" alt="سبد" />
          {cartCount > 0 && <span className="sx-count">{fa(cartCount)}</span>}
        </button>
      </header>

      <div className="sx-body">
        <div className="sx-in">
          {top.key === "profile" && (
            <ProfileSheet
              userId={top.userId}
              me={me}
              onPush={onPush}
              onCloseAll={onCloseAll}
              onStartChat={onStartChat}
              onRequestsChanged={onRequestsChanged}
              notify={notify}
            />
          )}
          {top.key === "members" && (
            <MembersSheet forumId={top.forumId} me={me} onPush={onPush} />
          )}
          {top.key === "store" && (
            <StoreSheet
              coachId={top.coachId}
              me={me}
              cart={cart}
              cartCount={cartCount}
              onAddToCart={onAddToCart}
              onSetCartQty={onSetCartQty}
              onPush={onPush}
              notify={notify}
            />
          )}
          {top.key === "cart" && (
            <CartSheet
              cart={cart}
              cartTotal={cartTotal}
              onSetCartQty={onSetCartQty}
              onRemoveFromCart={onRemoveFromCart}
              onClearCart={onClearCart}
              onReplace={onReplace}
              notify={notify}
            />
          )}
          {top.key === "orderDone" && (
            <OrderDoneSheet data={top.data} onCloseAll={onCloseAll} />
          )}
          {top.key === "leagues" && (
            <LeaguesSheet initialCat={top.initialCat} me={me} onPush={onPush} />
          )}
          {top.key === "chooseCoach" && (
            <ChooseCoachSheet
              me={me}
              onPush={onPush}
              onCloseAll={onCloseAll}
              onRequestsChanged={onRequestsChanged}
              notify={notify}
            />
          )}
          {top.key === "fullExercise" && (
            <FullExerciseSheet
              days={top.days}
              logs={top.logs}
              program={top.program}
              todayIdx={top.todayIdx}
              onPickDay={(i) => {
                onSelectExerciseDay(i);
                onCloseAll();
              }}
            />
          )}
          {top.key === "fullDiet" && (
            <FullDietSheet meals={top.meals} logs={top.logs} plan={top.plan} />
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileSheet({ userId, me, onPush, onCloseAll, onStartChat, onRequestsChanged, notify }) {
  const [u, setU] = useState(null);
  const [reqInfo, setReqInfo] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [r1, r2] = await Promise.all([
        apiFetch(`/social/users/${userId}`),
        me.role === "athlete" ? apiFetch("/social/requests") : Promise.resolve(null),
      ]);
      if (!alive) return;
      if (r1 && r1.ok) setU(r1.data.user);
      if (r2 && r2.ok) setReqInfo(r2.data);
    })();
    return () => { alive = false; };
  }, [userId, me.role]);

  if (!u) return <p className="empty">در حال بارگذاری…</p>;

  const bmi = u.height && u.weight ? u.weight / Math.pow(u.height / 100, 2) : null;
  const isMyCoach = reqInfo?.my_coach?.id === u.id;
  const hasPending = !!reqInfo?.pending;

  async function requestCoach() {
    const res = await apiFetch("/social/requests", {
      method: "POST",
      body: JSON.stringify({ coach_id: u.id }),
    });
    if (res && res.ok) {
      notify(res.data.message || "درخواست ارسال شد");
      if (onRequestsChanged) onRequestsChanged();
      onCloseAll();
    } else {
      notify(res?.data?.error || "خطا در ارسال درخواست");
    }
  }

  return (
    <>
      <div className="sx-hero">
        <div className={"sx-av big" + (u.role === "coach" ? " coach" : "")}>{u.name[0] || "؟"}</div>
        <h1 className="sx-name">{u.name}</h1>
        <div className="sx-chips">
          <span className={"sx-chip" + (u.role === "coach" ? " coach" : "")}>
            {u.role === "coach" ? "مربی" : "ورزشکار"}
          </span>
          {u.id === me.id && <span className="sx-chip you">شما</span>}
          {u.league && <span className="sx-chip">لیگ {u.league.category}</span>}
        </div>
        <p className="sx-sub">{[u.city, u.country].filter((x) => x && x !== "—").join("، ") || "—"}</p>
      </div>

      <div className="sx-actions">
        {u.can_message && u.id !== me.id && (
          <button
            type="button"
            className="sx-btn primary"
            onClick={() => {
              onCloseAll();
              onStartChat(u.id);
            }}
          >
            <img className="sx-ic" src="/icons/message.svg" alt="" />
            <span>ارسال پیام</span>
          </button>
        )}
        {u.role === "coach" && (
          <button
            type="button"
            className="sx-btn"
            onClick={() => onPush({ key: "store", title: `فروشگاه ${u.name}`, coachId: u.id })}
          >
            <img className="sx-ic" src="/icons/store.svg" alt="" />
            <span>فروشگاه</span>
          </button>
        )}
        {me.role === "athlete" && u.role === "coach" && !isMyCoach && (
          <button
            type="button"
            className="sx-btn"
            disabled={hasPending}
            title={hasPending ? "ابتدا درخواست قبلی را لغو کنید" : ""}
            onClick={requestCoach}
          >
            {reqInfo?.my_coach ? "درخواست جایگزینی مربی" : "درخواست مربیگری"}
          </button>
        )}
      </div>

      {u.role === "athlete" ? (
        <div className="sx-grid">
          <div className="sx-stat"><strong>{u.height ? fa(u.height) : "—"}</strong><span>قد (سانتی‌متر)</span></div>
          <div className="sx-stat"><strong>{u.weight ? fa(u.weight, 1) : "—"}</strong><span>وزن (کیلوگرم)</span></div>
          <div className="sx-stat"><strong>{bmi ? fa(bmi, 1) : "—"}</strong><span>BMI</span></div>
          <div className="sx-stat"><strong>{u.league ? fa(u.league.level) : "—"}</strong><span>سطح</span></div>
        </div>
      ) : (
        <div className="sx-grid">
          <div className="sx-stat"><strong>{fa(u.athlete_count || 0)}</strong><span>ورزشکار</span></div>
          <div className="sx-stat"><strong>{fa(u.years || 0)}</strong><span>سال سابقه</span></div>
          <div className="sx-stat"><strong>{fa(u.store_count || 0)}</strong><span>محصول فروشگاه</span></div>
          <div className="sx-stat"><strong>{u.tier === "premium" ? "PRO" : "FREE"}</strong><span>سطح حساب</span></div>
        </div>
      )}

      <div className="sx-card">
        <div className="sx-kv"><span>ایمیل</span><strong>{u.email}</strong></div>
        {u.role === "coach" && <div className="sx-kv"><span>سابقه‌ی مربیگری</span><strong>{u.history || "—"}</strong></div>}
        {u.role === "athlete" && <div className="sx-kv"><span>مربی</span><strong>{u.coach ? u.coach.name : "بدون مربی"}</strong></div>}
        {u.league && (
          <div className="sx-kv">
            <span>لیگ</span>
            <strong>{u.league.category} · سطح {fa(u.league.level)} · {fa(u.league.xp)} XP</strong>
          </div>
        )}
      </div>

      <div className="sx-card">
        <h3>مدال‌ها و افتخارات</h3>
        {!u.medals?.length ? (
          <p className="empty">مدالی ثبت نشده است.</p>
        ) : (
          <ul className="medals">
            {u.medals.map((m, i) => (
              <li key={m.id || i}>
                <strong>{m.t}</strong>
                {m.s && <small>{m.s}</small>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function MembersSheet({ forumId, me, onPush }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    apiFetch(`/chat/forums/${forumId}/members`).then((res) => {
      if (res && res.ok) setData(res.data);
    });
  }, [forumId]);

  if (!data) return <p className="empty">در حال بارگذاری…</p>;

  return (
    <>
      <div className="sx-hero">
        <div className="sx-av big group">{data.forum.name[0]}</div>
        <h1 className="sx-name">{data.forum.name}</h1>
        <p className="sx-sub">{fa(data.members.length)} عضو</p>
      </div>
      <div className="sx-list">
        {data.members.map((m) => (
          <div
            key={m.id}
            className="sx-row"
            role="button"
            tabIndex={0}
            onClick={() => onPush({ key: "profile", title: m.name, userId: m.id })}
          >
            <div className={"sx-av" + (m.role === "coach" ? " coach" : "")}>{m.name[0]}</div>
            <div className="sx-rowbody">
              <strong>{m.name}</strong>
              <span>{m.city || m.category || "—"}</span>
            </div>
            <div className="sx-tags">
              <span className={"sx-chip" + (m.role === "coach" ? " coach" : "")}>
                {m.role === "coach" ? "مربی · مدیر" : "ورزشکار"}
              </span>
              {m.id === me.id && <span className="sx-chip you">شما</span>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function StoreSheet({ coachId, me, cart, cartCount, onAddToCart, onSetCartQty, onPush, notify }) {
  const [store, setStore] = useState(null);
  useEffect(() => {
    apiFetch(`/social/store/${coachId}`).then((res) => {
      if (res && res.ok) setStore(res.data.store);
    });
  }, [coachId]);

  if (!store) return <p className="empty">در حال بارگذاری فروشگاه…</p>;
  const qtyOf = (pid) => cart.find((x) => x.pid === pid)?.qty || 0;

  return (
    <>
      <div
        className="sx-row"
        role="button"
        tabIndex={0}
        onClick={() => onPush({ key: "profile", title: store.coach_name, userId: coachId })}
      >
        <div className="sx-av coach">{store.coach_name[0]}</div>
        <div className="sx-rowbody">
          <strong>فروشنده: {store.coach_name}</strong>
          <span>{fa(store.products.length)} محصول</span>
        </div>
      </div>

      {coachId === me.id && (
        <p className="sx-note">
          این فروشگاه شماست؛ خرید از فروشگاه خودتان ممکن نیست. محصولات را از «پروفایل» مدیریت کنید.
        </p>
      )}

      {!store.products.length && <p className="empty">این فروشگاه هنوز محصولی ندارد.</p>}

      <div className="sx-list">
        {store.products.map((p) => {
          const q = qtyOf(p.id);
          return (
            <div key={p.id} className="sx-prod">
              <div className="sx-rowbody">
                <strong>{p.name}</strong>
                <span className="sx-price">{fmtPrice(p.price)}</span>
              </div>
              {coachId !== me.id && (
                !q ? (
                  <button
                    type="button"
                    className="sx-btn primary"
                    onClick={() => {
                      onAddToCart(store, p);
                      notify("به سبد اضافه شد");
                    }}
                  >
                    افزودن به سبد
                  </button>
                ) : (
                  <div className="sx-step">
                    <button type="button" onClick={() => onSetCartQty(p.id, q - 1)}>−</button>
                    <span>{fa(q)}</span>
                    <button type="button" onClick={() => onSetCartQty(p.id, q + 1)}>+</button>
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>

      {cartCount > 0 && (
        <button
          type="button"
          className="sx-btn wide"
          onClick={() => onPush({ key: "cart", title: "سبد خرید" })}
        >
          مشاهده‌ی سبد خرید ({fa(cartCount)})
        </button>
      )}
    </>
  );
}

function CartSheet({ cart, cartTotal, onSetCartQty, onRemoveFromCart, onClearCart, onReplace, notify }) {
  const [busy, setBusy] = useState(false);

  if (!cart.length) {
    return <p className="empty" style={{ padding: "2.5rem 1rem" }}>سبد خرید شما خالی است.</p>;
  }

  const bySeller = {};
  cart.forEach((it) => {
    (bySeller[it.storeName] = bySeller[it.storeName] || []).push(it);
  });

  async function submitOrder() {
    setBusy(true);
    const items = cart.map((it) => ({ name: it.name, price: it.price, qty: it.qty }));
    const res = await apiFetch("/social/orders", {
      method: "POST",
      body: JSON.stringify({ items }),
    });
    setBusy(false);
    if (res && res.ok) {
      onClearCart();
      onReplace({ key: "orderDone", title: "سفارش ثبت شد", data: res.data });
    } else {
      notify(res?.data?.error || "خطا در ثبت سفارش");
    }
  }

  return (
    <>
      {Object.entries(bySeller).map(([sName, items]) => {
        const sub = items.reduce((s, it) => s + it.price * it.qty, 0);
        return (
          <section key={sName} className="sx-card">
            <h3>{sName}</h3>
            {items.map((it) => (
              <div key={it.pid} className="sx-line">
                <div className="sx-rowbody">
                  <strong>{it.name}</strong>
                  <span className="sx-price">{fmtPrice(it.price)} × {fa(it.qty)}</span>
                </div>
                <div className="sx-step">
                  <button type="button" onClick={() => onSetCartQty(it.pid, it.qty - 1)}>−</button>
                  <span>{fa(it.qty)}</span>
                  <button type="button" onClick={() => onSetCartQty(it.pid, it.qty + 1)}>+</button>
                </div>
                <button type="button" className="sx-x" onClick={() => onRemoveFromCart(it.pid)}>✕</button>
              </div>
            ))}
            <div className="sx-kv"><span>جمع این فروشگاه</span><strong>{fmtPrice(sub)}</strong></div>
          </section>
        );
      })}
      <div className="sx-total">
        <span>جمع کل</span>
        <strong>{fmtPrice(cartTotal)}</strong>
      </div>
      <button type="button" className="sx-btn primary wide" disabled={busy} onClick={submitOrder}>
        {busy ? "در حال ثبت…" : "ثبت سفارش"}
      </button>
    </>
  );
}

function OrderDoneSheet({ data, onCloseAll }) {
  return (
    <>
      <div className="sx-hero">
        <div className="sx-av big" style={{ background: "var(--red)" }}>✓</div>
        <h1 className="sx-name">سفارش شما ثبت شد</h1>
        <p className="sx-sub">کد پیگیری: {data.tracking_code}</p>
      </div>
      <div className="sx-card">
        {(data.items || []).map((l, i) => (
          <div key={i} className="sx-kv"><span>{l.name}</span><strong>× {fa(l.qty)}</strong></div>
        ))}
        <div className="sx-kv"><span>مبلغ کل</span><strong>{fmtPrice(data.total)}</strong></div>
      </div>
      <button type="button" className="sx-btn primary wide" onClick={onCloseAll}>بستن</button>
    </>
  );
}

function LeaguesSheet({ initialCat, me, onPush }) {
  const [data, setData] = useState(null);
  const [cat, setCat] = useState(initialCat || "مبتدی");
  const [scope, setScope] = useState("total");

  useEffect(() => {
    apiFetch("/social/leagues").then((res) => {
      if (res && res.ok) {
        setData(res.data);
        if (!initialCat && res.data.my_category) setCat(res.data.my_category);
      }
    });
  }, [initialCat]);

  if (!data) return <p className="empty">در حال بارگذاری لیگ‌ها…</p>;

  const list = [...(data.leagues[cat] || [])].sort((a, b) => {
    const va = scope === "week" ? a.week_xp : a.xp;
    const vb = scope === "week" ? b.week_xp : b.xp;
    return vb - va || a.name.localeCompare(b.name, "fa");
  });
  const myIdx = list.findIndex((r) => r.is_me);
  const above = myIdx > 0 ? list[myIdx - 1] : null;
  const gap = above
    ? (scope === "week" ? above.week_xp - list[myIdx].week_xp : above.xp - list[myIdx].xp)
    : 0;

  return (
    <>
      <div className="sx-chips row">
        {data.categories.map((c) => (
          <button
            key={c}
            type="button"
            className={"sx-fchip" + (c === cat ? " on" : "")}
            onClick={() => setCat(c)}
          >
            {c}{data.my_category === c ? " ★" : ""}
          </button>
        ))}
      </div>
      <div className="sx-chips row">
        {[
          ["total", "کل امتیاز"],
          ["week", "این هفته"],
        ].map(([k, t]) => (
          <button
            key={k}
            type="button"
            className={"sx-fchip" + (k === scope ? " on" : "")}
            onClick={() => setScope(k)}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="sx-card">
        <h3>لیگ {cat} · {fa(list.length)} ورزشکار</h3>
        {me.role === "athlete" ? (
          myIdx >= 0 ? (
            <>
              <strong className="sx-big">رتبه‌ی شما: {fa(myIdx + 1)} از {fa(list.length)}</strong>
              <span className="sx-note">
                {above ? `${fa(gap)} XP تا رتبه‌ی ${fa(myIdx)} (${above.name})` : "شما در صدر این لیگ هستید."}
              </span>
            </>
          ) : (
            <p className="sx-note">
              {data.my_category
                ? `شما در لیگ «${data.my_category}» رقابت می‌کنید؛ این لیگ فقط برای مشاهده است.`
                : "هنوز دسته‌ای برای شما ثبت نشده است."}
            </p>
          )
        ) : (
          <p className="sx-note">
            {list.some((x) => x.is_my_athlete)
              ? "ورزشکاران شما: " +
                list
                  .map((x, idx) => (x.is_my_athlete ? `${x.name} (رتبه‌ی ${fa(idx + 1)})` : null))
                  .filter(Boolean)
                  .join("، ")
              : "ورزشکاری از شما در این لیگ نیست."}
          </p>
        )}
        <p className="sx-note">
          هر ورزشکار بر اساس دسته‌ی خود (مبتدی، کاهش وزن یا حجم) رقابت می‌کند. تمرین (+۱۰ XP) و وعده‌ی غذایی (+۵ XP) امتیاز می‌دهند.
        </p>
      </div>

      <div className="sx-list">
        {!list.length && <p className="empty">هنوز ورزشکاری در این لیگ نیست.</p>}
        {list.map((r, i) => (
          <div
            key={r.id}
            className={"sx-row" + (r.is_me ? " mine" : "")}
            role="button"
            tabIndex={0}
            onClick={() => onPush({ key: "profile", title: r.name, userId: r.id })}
          >
            <span className={"sx-rank" + (i < 3 ? " r" + (i + 1) : "")}>{fa(i + 1)}</span>
            <div className="sx-av">{r.name[0]}</div>
            <div className="sx-rowbody">
              <strong>{r.name}</strong>
              <span>سطح {fa(r.level)}</span>
            </div>
            <div className="sx-tags">
              <strong className="sx-xp">{fa(scope === "week" ? r.week_xp : r.xp)} XP</strong>
              {r.is_me && <span className="sx-chip you">شما</span>}
              {!r.is_me && r.is_my_athlete && <span className="sx-chip you">ورزشکار شما</span>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function ChooseCoachSheet({ onPush, onCloseAll, onRequestsChanged, notify }) {
  const [coaches, setCoaches] = useState([]);
  const [reqInfo, setReqInfo] = useState(null);
  const [q, setQ] = useState("");

  async function load() {
    const [cRes, rRes] = await Promise.all([
      apiFetch(`/social/coaches?q=${encodeURIComponent(q.trim())}`),
      apiFetch("/social/requests"),
    ]);
    if (cRes && cRes.ok) setCoaches(cRes.data.coaches || []);
    if (rRes && rRes.ok) setReqInfo(rRes.data);
  }

  useEffect(() => {
    load();
  }, [q]);

  async function sendRequest(coachId) {
    const res = await apiFetch("/social/requests", {
      method: "POST",
      body: JSON.stringify({ coach_id: coachId }),
    });
    if (res && res.ok) {
      notify(res.data.message || "درخواست ارسال شد");
      if (onRequestsChanged) onRequestsChanged();
      onCloseAll();
    } else {
      notify(res?.data?.error || "خطا");
    }
  }

  async function cancelRequest(reqId) {
    const res = await apiFetch(`/social/requests/${reqId}/cancel`, { method: "POST" });
    if (res && res.ok) {
      notify("درخواست لغو شد");
      if (onRequestsChanged) onRequestsChanged();
      load();
    }
  }

  const pend = reqInfo?.pending;
  const myCoach = reqInfo?.my_coach;

  return (
    <>
      <p className="sx-note">
        {myCoach
          ? "برای تغییر مربی، مربی جدید را انتخاب کنید. تا زمان تأیید او، مربی فعلی شما می‌ماند."
          : "مربی مورد نظرتان را انتخاب کنید؛ پس از تأیید او، برنامه‌ها را از او دریافت می‌کنید."}
      </p>

      {pend ? (
        <div className="sx-card">
          <strong>درخواست شما برای {pend.coach_name} در انتظار تأیید است.</strong>
          <p className="sx-note">تا زمان پاسخ، درخواست دیگری نمی‌توانید بفرستید.</p>
          <button type="button" className="sx-btn" onClick={() => cancelRequest(pend.id)}>
            لغو درخواست
          </button>
        </div>
      ) : (
        <>
          <label className="sx-input">
            <img className="sx-ic" src="/icons/search.svg" alt="" />
            <input
              type="search"
              placeholder="جست‌وجوی نام یا ایمیل مربی…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <div className="sx-list">
            {coaches
              .filter((c) => !myCoach || c.id !== myCoach.id)
              .map((c) => (
                <div key={c.id} className="sx-card">
                  <div
                    className="sx-row nohover"
                    role="button"
                    tabIndex={0}
                    onClick={() => onPush({ key: "profile", title: c.name, userId: c.id })}
                  >
                    <div className="sx-av coach">{c.name[0]}</div>
                    <div className="sx-rowbody">
                      <strong>{c.name}</strong>
                      <span>{c.city} · {fa(c.years)} سال سابقه</span>
                    </div>
                    <span className="sx-chip">{fa(c.athlete_count)} ورزشکار</span>
                  </div>
                  <button type="button" className="sx-btn primary" onClick={() => sendRequest(c.id)}>
                    {myCoach ? "درخواست جایگزینی" : "ارسال درخواست"}
                  </button>
                </div>
              ))}
          </div>
        </>
      )}
    </>
  );
}

function FullExerciseSheet({ days, logs, program, todayIdx, onPickDay }) {
  return (
    <>
      <p className="sx-note">
        {program?.name || "برنامه‌ی تمرینی"} · {fa(program?.weeks || 1)} هفته. برای نمایش یک روز در صفحه، روی آن بزنید.
      </p>
      {days.map((day, i) => (
        <section key={i} className={"sx-card" + (i === todayIdx ? " today" : "")}>
          <button type="button" className="sx-dayhead" onClick={() => onPickDay(i)}>
            <div>
              <strong>{day.day_name || DAY_NAMES[i]}{i === todayIdx ? " (امروز)" : ""}</strong>
              <small style={{ display: "block", color: "var(--muted)" }}>{day.focus || ""}</small>
            </div>
            <span className="sx-chip">
              {day.rest
                ? "استراحت"
                : `${fa(day.list.filter((e) => logs[e.id]).length)} از ${fa(day.list.length)}`}
            </span>
          </button>
          {day.rest && <p className="sx-note">روز استراحت و ریکاوری</p>}
          {day.list.map((e) => (
            <div key={e.id} className={"sx-item" + (logs[e.id] ? " done" : "")}>
              <span className="sx-mark">{logs[e.id] ? "✓" : ""}</span>
              <div className="sx-rowbody">
                <strong>{e.name}</strong>
                <span>{e.sets || "—"}{e.rest ? " · استراحت " + e.rest : ""}</span>
              </div>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

function FullDietSheet({ meals, logs, plan }) {
  const totalKcal = meals.reduce((s, m) => s + (m.kcal || 0), 0);
  return (
    <>
      <p className="sx-note">
        {plan?.name || "برنامه‌ی غذایی"} · {fa(meals.length)} وعده در روز
        {totalKcal > 0 ? ` · مجموع ${fa(totalKcal)} کیلوکالری` : ""}
      </p>
      {!meals.length && <p className="empty">وعده‌ای ثبت نشده است.</p>}
      {meals.map((m) => (
        <div key={m.id} className={"sx-item" + (logs[m.id] ? " done" : "")}>
          <span className="sx-mark">{logs[m.id] ? "✓" : ""}</span>
          <div className="sx-rowbody">
            <strong>{m.name}{m.time ? " · " + m.time : ""}</strong>
            <span>{m.items || "—"}</span>
          </div>
          {m.kcal != null && <small>{fa(m.kcal)} کالری</small>}
        </div>
      ))}
    </>
  );
}
