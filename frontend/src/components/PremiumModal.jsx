import { useState } from "react";
import { apiFetch, saveAuth } from "../api";

export default function PremiumModal({ feature, role, onClose, onUpgraded, notify }) {
  const [loading, setLoading] = useState(false);

  if (!feature) return null;

  const isCoach = role === "coach";
  const msg =
    feature === "upgrade"
      ? isCoach
        ? "با اشتراک Premium به همه‌ی ابزارهای حرفه‌ای مدیریت ورزشکاران دسترسی پیدا می‌کنید."
        : "با اشتراک Premium به همه‌ی ابزارهای حرفه‌ای تمرین، تغذیه و پیشرفت دسترسی پیدا می‌کنید."
      : `برای استفاده از «${feature}» باید اشتراک Premium تهیه کنید.`;

  const bullets = isCoach
    ? [
        "پنل حرفه‌ای: مدیریت و دسته‌بندی تعداد زیادی ورزشکار",
        "قالب برنامه، کپی، ارسال گروهی و تقویم تمرینی",
        "اعلان و یادآوری پیشرفته‌ی خودکار",
        "صندوق اختصاصی پیام‌های اولویت‌دار",
      ]
    : [
        "تحلیل پیشرفته: نمودار روند وزن، چربی و گزارش پیشرفت",
        "محاسبه‌ی کالری و پیشنهاد جایگزین غذایی",
        "ثبت جزئیات ست‌ها (وزن، تکرار، رکورد) و گیمیفیکیشن",
        "ارسال پیام اولویت‌دار به مربی",
      ];

  async function handleBuy() {
    setLoading(true);
    const res = await apiFetch("/profile/upgrade", { method: "POST" });
    setLoading(false);
    if (res && res.ok) {
      if (res.data?.token && res.data?.user) {
        saveAuth(res.data.token, res.data.user);
      }
      onUpgraded();
      onClose();
      notify("اشتراک Premium فعال شد 🎉");
    } else {
      notify(res?.data?.error || "خطا در فعال‌سازی");
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-box premium" onClick={(e) => e.stopPropagation()}>
        <h2>{isCoach ? "🔒 مخصوص مربیان Premium" : "🔒 ویژه‌ی اعضای Premium"}</h2>
        <p>{msg}</p>
        <ul>
          {bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        <div className="pm-actions">
          <button type="button" className="pm-buy" onClick={handleBuy} disabled={loading}>
            {loading ? "در حال فعال‌سازی…" : "خرید اشتراک Premium"}
          </button>
          <button type="button" className="pm-close" onClick={onClose}>
            بعداً
          </button>
        </div>
      </div>
    </div>
  );
}
