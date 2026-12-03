const API_BASE = "/api";

let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export function getToken() {
  try {
    return localStorage.getItem("token");
  } catch {
    return null;
  }
}

export function getLocalUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

export function saveAuth(token, user) {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
  localStorage.setItem("role", user.role);
}

export function clearAuth() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("role");
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, { ...options, headers });

  if (res.status === 401 && path !== "/auth/login" && path !== "/auth/signup") {
    clearAuth();
    if (onUnauthorized) onUnauthorized();
    return null;
  }

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export const fa = (n, d = 0) =>
  Number(n || 0).toLocaleString("fa-IR", {
    maximumFractionDigits: d,
    minimumFractionDigits: d,
  });

export const fmtPrice = (n) => fa(n) + " تومان";

export const DAY_NAMES = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
export const DAY_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
export const CATS = ["کاهش وزن", "حجم", "مبتدی"];

export function msgTime(utc) {
  if (!utc) return "";
  const d = new Date(String(utc).replace(" ", "T") + "Z");
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("fa-IR", { hour: "numeric", minute: "2-digit" });
  }
  return (
    d.toLocaleDateString("fa-IR", { month: "numeric", day: "numeric" }) +
    " - " +
    d.toLocaleTimeString("fa-IR", { hour: "numeric", minute: "2-digit" })
  );
}
