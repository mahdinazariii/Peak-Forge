import { useState } from "react";
import { saveAuth } from "../api";

const normDigits = (s) =>
  String(s || "")
    .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace("٫", ".");

const num = (v) => parseFloat(normDigits(String(v || "").trim()));

export default function AuthPage({ onAuth, notify }) {
  const [mode, setMode] = useState("login"); // login | signup
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [loginErr, setLoginErr] = useState({});
  const [busy, setBusy] = useState(false);

  // Signup 3 steps
  const [step, setStep] = useState(1);
  const [showSignPw, setShowSignPw] = useState(false);
  const [signErr, setSignErr] = useState({});
  const [doneName, setDoneName] = useState(null);
  const [signedData, setSignedData] = useState(null);
  const [form, setForm] = useState({
    role: "",
    email: "",
    password: "",
    confirm: "",
    first: "",
    last: "",
    height: "",
    weight: "",
    country: "ایران",
    city: "",
    years: "",
    history: "",
    medals: "",
    terms: false,
  });

  // Forgot password modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [fgStep, setFgStep] = useState(1);
  const [fgEmail, setFgEmail] = useState("");
  const [fgNote, setFgNote] = useState("");
  const [fgCode, setFgCode] = useState("");
  const [fgPass, setFgPass] = useState("");

  function updateField(k, v) {
    setForm((prev) => ({ ...prev, [k]: v }));
    setSignErr((prev) => ({ ...prev, [k]: "" }));
  }

  function pwStrength(v) {
    let s = 0;
    if (v.length >= 8) s++;
    if (v.length >= 12) s++;
    if (/\p{L}/u.test(v) && /\d/.test(v)) s++;
    if (/[^\p{L}\d]/u.test(v)) s++;
    return s;
  }

  async function handleLogin(e) {
    e.preventDefault();
    const errs = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(loginEmail.trim())) {
      errs.email = "ایمیل معتبر وارد کنید.";
    }
    if (!loginPass) errs.password = "رمز عبور را وارد کنید.";
    setLoginErr(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPass }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || "خطا در ورود به حساب.");
        return;
      }
      saveAuth(data.token, data.user);
      notify("ورود موفقیت‌آمیز بود");
      onAuth(data.user);
    } catch {
      notify("خطا در برقراری ارتباط با سرور");
    } finally {
      setBusy(false);
    }
  }

  function validateStep(n) {
    const errs = {};
    if (n === 1) {
      if (!form.role) errs.role = "لطفاً یک نقش را انتخاب کنید.";
    } else if (n === 2) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
        errs.email = "ایمیل معتبر وارد کنید.";
      }
      if (!(form.password.length >= 8 && /\p{L}/u.test(form.password) && /\d/.test(form.password))) {
        errs.password = "رمز باید حداقل ۸ کاراکتر و شامل حرف و عدد باشد.";
      }
      if (form.confirm !== form.password) {
        errs.confirm = "تکرار رمز با رمز عبور یکسان نیست.";
      }
    } else if (n === 3) {
      if (!form.first.trim()) errs.first = "نام را وارد کنید.";
      if (!form.last.trim()) errs.last = "نام خانوادگی را وارد کنید.";
      if (form.role === "athlete" || form.height.trim()) {
        const h = num(form.height);
        if (isNaN(h) || h < 100 || h > 250) errs.height = "قد را بین ۱۰۰ تا ۲۵۰ سانتی‌متر وارد کنید.";
      }
      if (form.role === "athlete" || form.weight.trim()) {
        const w = num(form.weight);
        if (isNaN(w) || w < 30 || w > 250) errs.weight = "وزن را بین ۳۰ تا ۲۵۰ کیلوگرم وارد کنید.";
      }
      if (!form.country.trim()) errs.country = "کشور را وارد کنید.";
      if (!form.city.trim()) errs.city = "شهر را وارد کنید.";
      if (form.role === "coach" || form.years.trim()) {
        const y = num(form.years);
        if (isNaN(y) || y < 0 || y > 60) errs.years = "سال‌های سابقه را (۰ تا ۶۰) وارد کنید.";
      }
      if (!form.terms) errs.terms = "برای ادامه باید قوانین را بپذیرید.";
    }
    setSignErr(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSignupSubmit(e) {
    e.preventDefault();
    if (!validateStep(step)) return;
    if (step < 3) {
      setStep(step + 1);
      return;
    }

    setBusy(true);
    try {
      const payload = {
        role: form.role,
        email: form.email.trim(),
        password: form.password,
        first: form.first.trim(),
        last: form.last.trim(),
        height: num(form.height),
        weight: num(form.weight),
        country: form.country.trim(),
        city: form.city.trim(),
        years: num(form.years),
        cert: form.history.trim(),
        history: form.history.trim(),
        medals: form.medals.split("\n").map((s) => s.trim()).filter(Boolean),
      };
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const resp = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(resp.error || "خطا در ثبت‌نام.");
        return;
      }
      saveAuth(resp.token, resp.user);
      setDoneName(payload.first);
      setSignedData(resp.user);
    } catch {
      notify("خطا در برقراری ارتباط با سرور");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotSubmit(e) {
    e.preventDefault();
    if (fgStep === 1) {
      const res = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fgEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return notify(data.error || "خطا در ارسال کد");
      setFgNote(
        data.reset_code
          ? `کد بازیابی (شبیه‌سازی ایمیل): ${data.reset_code} — تا ۱۰ دقیقه معتبر است.`
          : "اگر ایمیل در سیستم ثبت شده باشد کد صادر شده است."
      );
      setFgStep(2);
    } else if (fgStep === 2) {
      const res = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fgEmail.trim(), code: fgCode.trim(), new_password: fgPass }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return notify(data.error || "خطا در تغییر رمز");
      setFgStep(3);
    }
  }

  const strength = pwStrength(form.password);
  const strengthLabels = ["بسیار ضعیف", "ضعیف", "متوسط", "خوب", "قوی"];

  return (
    <main className="auth">
      <header className="brand">
        <div className="logo" aria-hidden="true">◆</div>
        <h1>پلتفرم ورزشی Peak-Forge</h1>
        <p className="muted">تمرین، تغذیه و پیشرفت، در کنار مربی شما</p>
      </header>

      <div className="tabs" role="tablist">
        <button
          type="button"
          className={"tab" + (mode === "login" ? " active" : "")}
          onClick={() => setMode("login")}
        >
          ورود
        </button>
        <button
          type="button"
          className={"tab" + (mode === "signup" ? " active" : "")}
          onClick={() => setMode("signup")}
        >
          ثبت‌نام
        </button>
      </div>

      {mode === "login" ? (
        <section className="card">
          <form onSubmit={handleLogin} noValidate>
            <label className="field">
              ایمیل
              <input
                type="email"
                dir="ltr"
                value={loginEmail}
                onChange={(e) => {
                  setLoginEmail(e.target.value);
                  setLoginErr((p) => ({ ...p, email: "" }));
                }}
              />
              <small className="err">{loginErr.email || ""}</small>
            </label>
            <label className="field">
              رمز عبور
              <span className="pw">
                <input
                  type={showLoginPw ? "text" : "password"}
                  dir="ltr"
                  value={loginPass}
                  onChange={(e) => {
                    setLoginPass(e.target.value);
                    setLoginErr((p) => ({ ...p, password: "" }));
                  }}
                />
                <button
                  type="button"
                  className="eye"
                  onClick={() => setShowLoginPw(!showLoginPw)}
                >
                  {showLoginPw ? "پنهان" : "نمایش"}
                </button>
              </span>
              <small className="err">{loginErr.password || ""}</small>
            </label>
            <button
              type="button"
              className="link"
              style={{ alignSelf: "flex-start" }}
              onClick={() => {
                setFgStep(1);
                setFgEmail("");
                setFgCode("");
                setFgPass("");
                setForgotOpen(true);
              }}
            >
              رمز عبور را فراموش کرده‌اید؟
            </button>
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? "در حال ورود…" : "ورود"}
            </button>
            <p className="switch-txt muted">
              حساب ندارید؟{" "}
              <button type="button" className="link" onClick={() => setMode("signup")}>
                ثبت‌نام کنید
              </button>
            </p>
          </form>
        </section>
      ) : (
        <section className="card">
          {doneName ? (
            <div className="done">
              <div className="check-big">✓</div>
              <h2>{doneName} عزیز، خوش آمدید</h2>
              <p className="muted">
                حساب شما با اشتراک رایگان ساخته شد. هر زمان بخواهید می‌توانید به Premium ارتقا دهید.
              </p>
              <button
                type="button"
                className="btn primary"
                style={{ width: "100%" }}
                onClick={() => onAuth(signedData)}
              >
                ورود به برنامه
              </button>
            </div>
          ) : (
            <>
              <ol className="steps">
                <li className={step >= 1 ? "on" : ""}>نقش</li>
                <li className={step >= 2 ? "on" : ""}>حساب</li>
                <li className={step >= 3 ? "on" : ""}>مشخصات</li>
              </ol>

              <form onSubmit={handleSignupSubmit} noValidate>
                {step === 1 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
                    <strong>می‌خواهید با چه نقشی وارد شوید؟</strong>
                    <div className="roles">
                      <label className="role">
                        <input
                          type="radio"
                          name="role"
                          value="athlete"
                          checked={form.role === "athlete"}
                          onChange={(e) => updateField("role", e.target.value)}
                        />
                        <span className="role-box">
                          <strong>ورزشکار</strong>
                          <small>برنامه‌ی تمرین و تغذیه، چت با مربی و پیگیری پیشرفت</small>
                        </span>
                      </label>
                      <label className="role">
                        <input
                          type="radio"
                          name="role"
                          value="coach"
                          checked={form.role === "coach"}
                          onChange={(e) => updateField("role", e.target.value)}
                        />
                        <span className="role-box">
                          <strong>مربی</strong>
                          <small>مدیریت ورزشکاران، ارسال برنامه و فروشگاه اختصاصی</small>
                        </span>
                      </label>
                    </div>
                    <small className="err">{signErr.role || ""}</small>
                  </div>
                )}

                {step === 2 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
                    <strong>اطلاعات ورود</strong>
                    <label className="field">
                      ایمیل
                      <input
                        type="email"
                        dir="ltr"
                        value={form.email}
                        onChange={(e) => updateField("email", e.target.value)}
                      />
                      <small className="err">{signErr.email || ""}</small>
                    </label>
                    <label className="field">
                      رمز عبور
                      <span className="pw">
                        <input
                          type={showSignPw ? "text" : "password"}
                          dir="ltr"
                          value={form.password}
                          onChange={(e) => updateField("password", e.target.value)}
                        />
                        <button
                          type="button"
                          className="eye"
                          onClick={() => setShowSignPw(!showSignPw)}
                        >
                          {showSignPw ? "پنهان" : "نمایش"}
                        </button>
                      </span>
                      <span className="meter">
                        <i style={{ width: (form.password ? Math.max(strength, 1) * 25 : 0) + "%" }} />
                      </span>
                      <small className="hint">
                        {form.password
                          ? `قدرت رمز: ${strengthLabels[strength]}`
                          : "حداقل ۸ کاراکتر، شامل حرف و عدد"}
                      </small>
                      <small className="err">{signErr.password || ""}</small>
                    </label>
                    <label className="field">
                      تکرار رمز عبور
                      <input
                        type="password"
                        dir="ltr"
                        value={form.confirm}
                        onChange={(e) => updateField("confirm", e.target.value)}
                      />
                      <small className="err">{signErr.confirm || ""}</small>
                    </label>
                  </div>
                )}

                {step === 3 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
                    <strong>مشخصات شما</strong>
                    <div className="grid">
                      <label className="field">
                        نام
                        <input value={form.first} onChange={(e) => updateField("first", e.target.value)} />
                        <small className="err">{signErr.first || ""}</small>
                      </label>
                      <label className="field">
                        نام خانوادگی
                        <input value={form.last} onChange={(e) => updateField("last", e.target.value)} />
                        <small className="err">{signErr.last || ""}</small>
                      </label>
                      <label className="field">
                        قد (سانتی‌متر)
                        <input value={form.height} onChange={(e) => updateField("height", e.target.value)} />
                        <small className="err">{signErr.height || ""}</small>
                      </label>
                      <label className="field">
                        وزن (کیلوگرم)
                        <input value={form.weight} onChange={(e) => updateField("weight", e.target.value)} />
                        <small className="err">{signErr.weight || ""}</small>
                      </label>
                      <label className="field">
                        کشور
                        <input value={form.country} onChange={(e) => updateField("country", e.target.value)} />
                        <small className="err">{signErr.country || ""}</small>
                      </label>
                      <label className="field">
                        شهر
                        <input value={form.city} onChange={(e) => updateField("city", e.target.value)} />
                        <small className="err">{signErr.city || ""}</small>
                      </label>
                      <label className="field">
                        سال‌های سابقه‌ی ورزشی
                        <input value={form.years} onChange={(e) => updateField("years", e.target.value)} />
                        <small className="err">{signErr.years || ""}</small>
                      </label>
                      <label className="field wide">
                        توضیح سابقه‌ی ورزشی <em>(اختیاری)</em>
                        <input
                          placeholder="مثلاً ۳ سال بدنسازی، ۲ سال کراس‌فیت"
                          value={form.history}
                          onChange={(e) => updateField("history", e.target.value)}
                        />
                      </label>
                      <label className="field wide">
                        مدال‌ها و افتخارات <em>(اختیاری)</em>
                        <textarea
                          rows={2}
                          placeholder="هر مورد در یک خط"
                          value={form.medals}
                          onChange={(e) => updateField("medals", e.target.value)}
                        />
                      </label>
                    </div>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={form.terms}
                        onChange={(e) => updateField("terms", e.target.checked)}
                      />
                      <span>قوانین و حریم خصوصی را می‌پذیرم</span>
                    </label>
                    <small className="err">{signErr.terms || ""}</small>
                  </div>
                )}

                <div className="nav">
                  {step > 1 && (
                    <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>
                      قبلی
                    </button>
                  )}
                  <button type="submit" className="btn primary" disabled={busy}>
                    {step === 3 ? (busy ? "در حال ساخت…" : "ساخت حساب") : "ادامه"}
                  </button>
                </div>

                <p className="switch-txt muted">
                  حساب دارید؟{" "}
                  <button type="button" className="link" onClick={() => setMode("login")}>
                    وارد شوید
                  </button>
                </p>
              </form>
            </>
          )}
        </section>
      )}

      {forgotOpen && (
        <div className="modal-backdrop" onClick={() => setForgotOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2>بازیابی رمز عبور</h2>
            <form onSubmit={handleForgotSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
              {fgStep === 1 && (
                <>
                  <p className="muted">ایمیل حساب‌ات را بزن تا کد بازیابی صادر شود.</p>
                  <label className="field">
                    ایمیل
                    <input type="email" dir="ltr" required value={fgEmail} onChange={(e) => setFgEmail(e.target.value)} />
                  </label>
                  <button className="btn primary" type="submit">دریافت کد</button>
                </>
              )}
              {fgStep === 2 && (
                <>
                  <p className="muted">{fgNote}</p>
                  <label className="field">
                    کد ۶ رقمی
                    <input dir="ltr" required value={fgCode} onChange={(e) => setFgCode(e.target.value)} />
                  </label>
                  <label className="field">
                    رمز عبور جدید
                    <input type="password" dir="ltr" required value={fgPass} onChange={(e) => setFgPass(e.target.value)} />
                  </label>
                  <button className="btn primary" type="submit">تغییر رمز</button>
                </>
              )}
              {fgStep === 3 && (
                <>
                  <p>✅ رمز عبور عوض شد. حالا با رمز جدید وارد شو.</p>
                  <button className="btn primary" type="button" onClick={() => setForgotOpen(false)}>باشه</button>
                </>
              )}
            </form>
            <button type="button" className="link" onClick={() => setForgotOpen(false)}>انصراف</button>
          </div>
        </div>
      )}
    </main>
  );
}
