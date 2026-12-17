import { useEffect, useState } from "react";
import {
  apiFetch,
  clearAuth,
  fa,
  getLocalUser,
  getToken,
  saveAuth,
  setUnauthorizedHandler,
} from "./api";
import PremiumModal from "./components/PremiumModal";
import SheetModal from "./components/SheetModal";
import AuthPage from "./pages/AuthPage";
import AthleteApp from "./pages/AthleteApp";
import CoachApp from "./pages/CoachApp";

const todayIdx = (new Date().getDay() + 1) % 7;

export default function App() {
  const [user, setUser] = useState(() => (getToken() ? getLocalUser() : null));
  const [toastMsg, setToastMsg] = useState(null);
  const [premiumFeature, setPremiumFeature] = useState(null);
  const [sheetStack, setSheetStack] = useState([]);
  const [requestVersion, setRequestVersion] = useState(0);
  const [selectedExerciseDay, setSelectedExerciseDay] = useState(todayIdx);
  const [pendingChatPeer, setPendingChatPeer] = useState(null);

  // Per-user cart in localStorage
  const cartKey = user ? `cart_u_${user.id}` : "cart_guest";
  const [cart, setCart] = useState([]);

  useEffect(() => {
    try {
      setCart(JSON.parse(localStorage.getItem(cartKey) || "[]"));
    } catch {
      setCart([]);
    }
  }, [cartKey]);

  function updateCart(next) {
    setCart(next);
    try {
      localStorage.setItem(cartKey, JSON.stringify(next));
    } catch {}
  }

  function notify(msg) {
    setToastMsg(msg);
  }

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setSheetStack([]);
    });
  }, []);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape" && sheetStack.length) {
        e.preventDefault();
        setSheetStack((s) => s.slice(0, -1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetStack.length]);

  async function refreshUser() {
    const res = await apiFetch("/profile");
    if (res && res.ok && res.data.user) {
      const token = getToken();
      if (token) saveAuth(token, res.data.user);
      setUser(res.data.user);
    }
  }

  async function handleLogout() {
    try {
      if (getToken()) {
        await apiFetch("/auth/logout", { method: "POST" });
      }
    } catch {}
    clearAuth();
    setUser(null);
    setSheetStack([]);
    notify("خارج شدید");
  }

  function addToCart(store, product) {
    const existing = cart.find((x) => x.pid === product.id);
    if (existing) {
      updateCart(cart.map((x) => (x.pid === product.id ? { ...x, qty: x.qty + 1 } : x)));
    } else {
      updateCart([
        ...cart,
        {
          sid: store.coach_id,
          storeName: store.name,
          pid: product.id,
          name: product.name,
          price: product.price,
          qty: 1,
        },
      ]);
    }
  }

  function setCartQty(pid, q) {
    if (q <= 0) {
      updateCart(cart.filter((x) => x.pid !== pid));
    } else {
      updateCart(cart.map((x) => (x.pid === pid ? { ...x, qty: Math.min(99, q) } : x)));
    }
  }

  const cartCount = cart.reduce((s, it) => s + it.qty, 0);
  const cartTotal = cart.reduce((s, it) => s + it.price * it.qty, 0);

  return (
    <>
      {!user ? (
        <AuthPage onAuth={(u) => setUser(u)} notify={notify} />
      ) : user.role === "coach" ? (
        <CoachApp
          user={user}
          onUserUpdated={refreshUser}
          onLogout={handleLogout}
          onOpenPremium={setPremiumFeature}
          onPushSheet={(s) => setSheetStack((prev) => [...prev, s])}
          notify={notify}
          cartCount={cartCount}
          requestVersion={requestVersion}
          onRequestsChanged={() => setRequestVersion((v) => v + 1)}
          pendingChatPeer={pendingChatPeer}
          clearPendingChatPeer={() => setPendingChatPeer(null)}
        />
      ) : (
        <AthleteApp
          user={user}
          onUserUpdated={refreshUser}
          onLogout={handleLogout}
          onOpenPremium={setPremiumFeature}
          onPushSheet={(s) => setSheetStack((prev) => [...prev, s])}
          notify={notify}
          cartCount={cartCount}
          requestVersion={requestVersion}
          onRequestsChanged={() => setRequestVersion((v) => v + 1)}
          selectedExerciseDay={selectedExerciseDay}
          setSelectedExerciseDay={setSelectedExerciseDay}
          pendingChatPeer={pendingChatPeer}
          clearPendingChatPeer={() => setPendingChatPeer(null)}
        />
      )}

      {user && cartCount > 0 && sheetStack.length === 0 && (
        <button
          type="button"
          className="sx-fab"
          aria-label="سبد خرید"
          onClick={() => setSheetStack([{ key: "cart", title: "سبد خرید" }])}
        >
          <img className="sx-ic" src="/icons/cart.svg" alt="سبد" />
          <span className="sx-count">{fa(cartCount)}</span>
        </button>
      )}

      {user && (
        <SheetModal
          stack={sheetStack}
          me={user}
          cart={cart}
          cartCount={cartCount}
          cartTotal={cartTotal}
          onAddToCart={addToCart}
          onSetCartQty={setCartQty}
          onRemoveFromCart={(pid) => updateCart(cart.filter((x) => x.pid !== pid))}
          onClearCart={() => updateCart([])}
          onPush={(s) => setSheetStack((prev) => [...prev, s])}
          onReplace={(s) => setSheetStack((prev) => [...prev.slice(0, -1), s])}
          onPop={() => setSheetStack((prev) => prev.slice(0, -1))}
          onCloseAll={() => setSheetStack([])}
          onStartChat={(peerId) => setPendingChatPeer(peerId)}
          onSelectExerciseDay={setSelectedExerciseDay}
          onRequestsChanged={() => setRequestVersion((v) => v + 1)}
          notify={notify}
        />
      )}

      <PremiumModal
        feature={premiumFeature}
        role={user?.role}
        onClose={() => setPremiumFeature(null)}
        onUpgraded={refreshUser}
        notify={notify}
      />

      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
      )}
    </>
  );
}
