import { useEffect, useState } from "react";
import { apiFetch } from "../api";

export default function SearchBox({ onOpenProfile, onStartChat }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const query = q.trim();
    if (!query) {
      setUsers([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await apiFetch(
        `/social/search?q=${encodeURIComponent(query)}&role=${encodeURIComponent(role)}`
      );
      if (alive) {
        setLoading(false);
        if (res && res.ok) setUsers(res.data.users || []);
      }
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, role]);

  return (
    <div className="sx-search">
      <label className="sx-input">
        <img className="sx-ic" src="/icons/search.svg" alt="" />
        <input
          type="search"
          placeholder="جست‌وجوی نام یا ایمیل…"
          aria-label="جست‌وجوی نام یا ایمیل"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>

      <div className="sx-chips row">
        {[
          ["all", "همه"],
          ["athlete", "ورزشکار"],
          ["coach", "مربی"],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={"sx-fchip" + (role === k ? " on" : "")}
            onClick={() => setRole(k)}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="sx-note">
        گفت‌وگوی شخصی فقط بین مربی و ورزشکارِ متصل ممکن است؛ برای بقیه فقط مشاهده‌ی پروفایل.
      </p>

      <div className="sx-results" aria-live="polite">
        {!q.trim() && <p className="empty">نام یا ایمیل مربی یا ورزشکار را وارد کنید.</p>}
        {q.trim() && loading && <p className="empty">در حال جست‌وجو…</p>}
        {q.trim() && !loading && !users.length && <p className="empty">نتیجه‌ای پیدا نشد.</p>}
        {users.map((u) => (
          <div
            key={u.id}
            className="sx-row"
            role="button"
            tabIndex={0}
            onClick={() => onOpenProfile(u.id)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpenProfile(u.id)}
          >
            <div className={"sx-av" + (u.role === "coach" ? " coach" : "")}>
              {u.name[0] || "؟"}
            </div>
            <div className="sx-rowbody">
              <strong>{u.name}</strong>
              <span>{u.city} · {u.email_masked}</span>
            </div>
            <div className="sx-tags">
              <span className={"sx-chip" + (u.role === "coach" ? " coach" : "")}>
                {u.role === "coach" ? "مربی" : "ورزشکار"}
              </span>
              {u.is_my_coach && <span className="sx-chip you">مربی من</span>}
              {u.is_my_athlete && <span className="sx-chip you">ورزشکار شما</span>}
            </div>
            {u.can_message && (
              <button
                type="button"
                className="sx-iconbtn"
                title="ارسال پیام"
                aria-label={`ارسال پیام به ${u.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onStartChat(u.id);
                }}
              >
                <img className="sx-ic" src="/icons/message.svg" alt="پیام" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
