const express = require('express');
const { dbAsync } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { XP_PER_LEVEL } = require('../game');

const router = express.Router();

const FREE_ATHLETE_LIMIT = 5;
const LEAGUE_CATS = ['مبتدی', 'کاهش وزن', 'حجم'];

const fullName = (u) => `${u.first_name || ''} ${u.last_name || ''}`.trim();
const maskEmail = (email) => {
  if (!email) return '—';
  const [l, d] = String(email).split('@');
  return d ? `${l[0] || '*'}***@${d}` : '—';
};

async function ensureCoachDefaultProducts(coachId) {
  const existing = await dbAsync.get(
    'SELECT COUNT(*) AS c FROM store_products WHERE coach_id = ?',
    [coachId]
  );
  if ((existing?.c || 0) === 0) {
    const defaults = [
      ['پروتئین وی ۲ پوند', 1450000],
      ['کش تمرینی مقاومتی', 320000],
      ['پکیج مشاوره‌ی ماهانه', 900000],
    ];
    for (const [name, price] of defaults) {
      await dbAsync.run(
        'INSERT INTO store_products (coach_id, name, price) VALUES (?, ?, ?)',
        [coachId, name, price]
      );
    }
  }
}

// ── Search users ──────────────────────────────────────────────────────────────

router.get('/search', authMiddleware, async (req, res) => {
  try {
    const me = req.user.id;
    const q = String(req.query.q || '').trim().toLowerCase();
    const role = String(req.query.role || 'all');

    const rows = await dbAsync.all(
      `SELECT id, email, role, first_name, last_name, city, country, tier
       FROM users
       WHERE id != ?
       ORDER BY first_name, last_name`,
      [me]
    );

    const links = await dbAsync.all(
      'SELECT coach_id, athlete_id FROM coach_athletes WHERE coach_id = ? OR athlete_id = ?',
      [me, me]
    );
    const myCoachIds = new Set(links.filter((l) => l.athlete_id === me).map((l) => l.coach_id));
    const myAthleteIds = new Set(links.filter((l) => l.coach_id === me).map((l) => l.athlete_id));

    const results = rows
      .filter((u) => role === 'all' || u.role === role)
      .filter((u) => {
        if (!q) return true;
        return fullName(u).toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q);
      })
      .slice(0, 25)
      .map((u) => ({
        id: u.id,
        name: fullName(u),
        role: u.role,
        city: u.city || '—',
        country: u.country || '—',
        tier: u.tier,
        email_masked: maskEmail(u.email),
        is_my_coach: myCoachIds.has(u.id),
        is_my_athlete: myAthleteIds.has(u.id),
        can_message: myCoachIds.has(u.id) || myAthleteIds.has(u.id),
      }));

    return res.json({ users: results });
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

// ── Public profile ────────────────────────────────────────────────────────────

router.get('/users/:id', authMiddleware, async (req, res) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    const me = req.user.id;
    const u = await dbAsync.get(
      'SELECT id, email, role, first_name, last_name, city, country, tier FROM users WHERE id = ?',
      [targetId]
    );
    if (!u) return res.status(404).json({ error: 'کاربر یافت نشد.' });

    const link = await dbAsync.get(
      `SELECT id FROM coach_athletes
       WHERE (coach_id = ? AND athlete_id = ?) OR (coach_id = ? AND athlete_id = ?)`,
      [me, targetId, targetId, me]
    );

    let extra = {};
    let medals = [];
    let coachInfo = null;
    let leagueInfo = null;
    let storeCount = 0;

    if (u.role === 'athlete') {
      const ap = (await dbAsync.get('SELECT height, weight FROM athlete_profiles WHERE user_id = ?', [u.id])) || {};
      extra = { height: ap.height, weight: ap.weight };
      medals = await dbAsync.all(
        'SELECT id, title AS t, detail AS s FROM athlete_medals WHERE athlete_id = ? ORDER BY id ASC',
        [u.id]
      );
      const ca = await dbAsync.get(
        `SELECT ca.coach_id, ca.category, c.first_name, c.last_name
         FROM coach_athletes ca JOIN users c ON c.id = ca.coach_id
         WHERE ca.athlete_id = ? ORDER BY ca.id DESC LIMIT 1`,
        [u.id]
      );
      if (ca) {
        coachInfo = { id: ca.coach_id, name: `${ca.first_name} ${ca.last_name}` };
        if (ca.category) {
          const g = await dbAsync.get('SELECT xp FROM athlete_game WHERE user_id = ?', [u.id]);
          const xp = g?.xp || 0;
          leagueInfo = { category: ca.category, level: Math.floor(xp / XP_PER_LEVEL) + 1, xp };
        }
      }
    } else {
      const cp = (await dbAsync.get('SELECT experience_years, certifications FROM coach_profiles WHERE user_id = ?', [u.id])) || {};
      const cnt = await dbAsync.get('SELECT COUNT(*) AS c FROM coach_athletes WHERE coach_id = ?', [u.id]);
      extra = { years: cp.experience_years, history: cp.certifications, athlete_count: cnt?.c || 0 };
      medals = await dbAsync.all(
        'SELECT id, title AS t, detail AS s FROM coach_honors WHERE coach_id = ? ORDER BY id ASC',
        [u.id]
      );
      await ensureCoachDefaultProducts(u.id);
      const sc = await dbAsync.get('SELECT COUNT(*) AS c FROM store_products WHERE coach_id = ?', [u.id]);
      storeCount = sc?.c || 0;
    }

    return res.json({
      user: {
        id: u.id,
        name: fullName(u),
        role: u.role,
        city: u.city || '—',
        country: u.country || '—',
        tier: u.tier,
        email: u.id === me ? u.email : maskEmail(u.email),
        ...extra,
        medals,
        coach: coachInfo,
        league: leagueInfo,
        store_count: storeCount,
        can_message: !!link,
      },
    });
  } catch (err) {
    console.error('Public profile error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

// ── Coaches directory & Coaching requests ─────────────────────────────────────

router.get('/coaches', authMiddleware, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const rows = await dbAsync.all(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.city, u.country, u.tier,
              cp.experience_years, cp.certifications,
              (SELECT COUNT(*) FROM coach_athletes ca WHERE ca.coach_id = u.id) AS athlete_count
       FROM users u
       LEFT JOIN coach_profiles cp ON cp.user_id = u.id
       WHERE u.role = 'coach'
       ORDER BY athlete_count DESC, u.id ASC`
    );
    const coaches = rows
      .filter((c) => !q || fullName(c).toLowerCase().includes(q) || (c.email || '').toLowerCase().includes(q))
      .map((c) => ({
        id: c.id,
        name: fullName(c),
        city: c.city || '—',
        years: c.experience_years || 0,
        history: c.certifications || '',
        tier: c.tier,
        athlete_count: c.athlete_count || 0,
      }));
    return res.json({ coaches });
  } catch (err) {
    console.error('List coaches error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.get('/requests', authMiddleware, async (req, res) => {
  try {
    const me = req.user.id;
    if (req.user.role === 'athlete') {
      const pending = await dbAsync.get(
        `SELECT r.id, r.coach_id, r.status, u.first_name, u.last_name
         FROM coaching_requests r JOIN users u ON u.id = r.coach_id
         WHERE r.athlete_id = ? AND r.status = 'pending'
         ORDER BY r.id DESC LIMIT 1`,
        [me]
      );
      const notice = await dbAsync.get(
        `SELECT r.id, r.coach_id, r.status, u.first_name, u.last_name
         FROM coaching_requests r JOIN users u ON u.id = r.coach_id
         WHERE r.athlete_id = ? AND r.ack = 0 AND r.status IN ('accepted', 'rejected')
         ORDER BY r.id DESC LIMIT 1`,
        [me]
      );
      const myCoach = await dbAsync.get(
        `SELECT u.id, u.first_name, u.last_name, u.city, cp.experience_years
         FROM coach_athletes ca
         JOIN users u ON u.id = ca.coach_id
         LEFT JOIN coach_profiles cp ON cp.user_id = u.id
         WHERE ca.athlete_id = ? ORDER BY ca.id DESC LIMIT 1`,
        [me]
      );
      return res.json({
        my_coach: myCoach ? {
          id: myCoach.id,
          name: fullName(myCoach),
          city: myCoach.city || '—',
          years: myCoach.experience_years || 0,
        } : null,
        pending: pending ? { id: pending.id, coach_id: pending.coach_id, coach_name: fullName(pending) } : null,
        notice: notice ? { id: notice.id, coach_id: notice.coach_id, coach_name: fullName(notice), status: notice.status } : null,
      });
    }

    const incoming = await dbAsync.all(
      `SELECT r.id, r.athlete_id, r.created_at, u.first_name, u.last_name, u.city,
              (SELECT COUNT(*) FROM coach_athletes ca WHERE ca.athlete_id = u.id AND ca.coach_id != ?) AS has_other_coach
       FROM coaching_requests r
       JOIN users u ON u.id = r.athlete_id
       WHERE r.coach_id = ? AND r.status = 'pending'
       ORDER BY r.id DESC`,
      [me, me]
    );
    return res.json({
      incoming: incoming.map((r) => ({
        id: r.id,
        athlete_id: r.athlete_id,
        athlete_name: fullName(r),
        city: r.city || '—',
        is_switch: (r.has_other_coach || 0) > 0,
      })),
    });
  } catch (err) {
    console.error('GET requests error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.post('/requests', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'athlete') {
      return res.status(403).json({ error: 'فقط ورزشکاران می‌توانند درخواست مربیگری بفرستند.' });
    }
    const coachId = parseInt(req.body.coach_id, 10);
    const coach = await dbAsync.get("SELECT id FROM users WHERE id = ? AND role = 'coach'", [coachId]);
    if (!coach) return res.status(404).json({ error: 'مربی یافت نشد.' });

    const alreadyLinked = await dbAsync.get(
      'SELECT id FROM coach_athletes WHERE coach_id = ? AND athlete_id = ?',
      [coachId, req.user.id]
    );
    if (alreadyLinked) return res.status(409).json({ error: 'این مربی هم‌اکنون مربی شماست.' });

    const pend = await dbAsync.get(
      "SELECT id FROM coaching_requests WHERE athlete_id = ? AND status = 'pending'",
      [req.user.id]
    );
    if (pend) return res.status(409).json({ error: 'ابتدا درخواست قبلی را لغو کنید.' });

    const r = await dbAsync.run(
      "INSERT INTO coaching_requests (athlete_id, coach_id, status) VALUES (?, ?, 'pending')",
      [req.user.id, coachId]
    );
    return res.status(201).json({ message: 'درخواست ارسال شد.', id: r.lastID });
  } catch (err) {
    console.error('POST request error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.post('/requests/:id/cancel', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'athlete') return res.status(403).json({ error: 'دسترسی فقط برای ورزشکاران.' });
    const r = await dbAsync.run(
      "UPDATE coaching_requests SET status = 'cancelled' WHERE id = ? AND athlete_id = ? AND status = 'pending'",
      [req.params.id, req.user.id]
    );
    if (!r.changes) return res.status(404).json({ error: 'درخواست معتبر یافت نشد.' });
    return res.json({ message: 'درخواست لغو شد.' });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.post('/requests/:id/ack', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'athlete') return res.status(403).json({ error: 'دسترسی فقط برای ورزشکاران.' });
    const r = await dbAsync.run(
      'UPDATE coaching_requests SET ack = 1 WHERE id = ? AND athlete_id = ?',
      [req.params.id, req.user.id]
    );
    if (!r.changes) return res.status(404).json({ error: 'اعلان یافت نشد.' });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.post('/requests/:id/accept', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'coach') return res.status(403).json({ error: 'دسترسی فقط برای مربیان.' });
    const reqRow = await dbAsync.get(
      "SELECT * FROM coaching_requests WHERE id = ? AND coach_id = ? AND status = 'pending'",
      [req.params.id, req.user.id]
    );
    if (!reqRow) return res.status(404).json({ error: 'درخواست معتبر نیست.' });

    const alreadyMine = await dbAsync.get(
      'SELECT id FROM coach_athletes WHERE coach_id = ? AND athlete_id = ?',
      [req.user.id, reqRow.athlete_id]
    );
    if (!alreadyMine && (req.user.tier || 'free') === 'free') {
      const cnt = await dbAsync.get('SELECT COUNT(*) AS c FROM coach_athletes WHERE coach_id = ?', [req.user.id]);
      if ((cnt?.c || 0) >= FREE_ATHLETE_LIMIT) {
        return res.status(403).json({ error: 'ظرفیت اشتراک رایگان تکمیل شده است.', premium: true });
      }
    }

    // Replace previous coach link for this athlete so each athlete has one primary coach
    await dbAsync.run('DELETE FROM coach_athletes WHERE athlete_id = ?', [reqRow.athlete_id]);
    await dbAsync.run(
      'INSERT OR IGNORE INTO coach_athletes (coach_id, athlete_id) VALUES (?, ?)',
      [req.user.id, reqRow.athlete_id]
    );
    await dbAsync.run("UPDATE coaching_requests SET status = 'accepted', ack = 0 WHERE id = ?", [reqRow.id]);
    await dbAsync.run(
      "UPDATE coaching_requests SET status = 'cancelled' WHERE athlete_id = ? AND id != ? AND status = 'pending'",
      [reqRow.athlete_id, reqRow.id]
    );

    return res.json({ message: 'ورزشکار به لیست شما اضافه شد.' });
  } catch (err) {
    console.error('Accept request error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.post('/requests/:id/reject', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'coach') return res.status(403).json({ error: 'دسترسی فقط برای مربیان.' });
    const resUpd = await dbAsync.run(
      "UPDATE coaching_requests SET status = 'rejected', ack = 0 WHERE id = ? AND coach_id = ? AND status = 'pending'",
      [req.params.id, req.user.id]
    );
    if (!resUpd.changes) return res.status(404).json({ error: 'درخواست معتبر نیست.' });
    return res.json({ message: 'درخواست رد شد.' });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.delete('/my-coach', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'athlete') return res.status(403).json({ error: 'دسترسی غیرمجاز.' });
    await dbAsync.run('DELETE FROM coach_athletes WHERE athlete_id = ?', [req.user.id]);
    return res.json({ message: 'مربی حذف شد.' });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.delete('/athletes/:athleteId', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'coach') return res.status(403).json({ error: 'دسترسی فقط برای مربیان.' });
    const r = await dbAsync.run(
      'DELETE FROM coach_athletes WHERE coach_id = ? AND athlete_id = ?',
      [req.user.id, req.params.athleteId]
    );
    if (!r.changes) return res.status(404).json({ error: 'ورزشکار در لیست شما نیست.' });
    return res.json({ message: 'ورزشکار از لیست شما حذف شد.' });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

// ── Competitive Leagues ───────────────────────────────────────────────────────

router.get('/leagues', authMiddleware, async (req, res) => {
  try {
    const me = req.user.id;
    const since7 = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

    const rows = await dbAsync.all(
      `SELECT u.id, u.first_name, u.last_name, ca.coach_id, ca.category,
              COALESCE(ag.xp, 0) AS xp,
              (
                COALESCE((SELECT COUNT(*) FROM exercise_logs el WHERE el.athlete_id = u.id AND el.xp_awarded = 1 AND el.log_date >= ?), 0) * 10 +
                COALESCE((SELECT COUNT(*) FROM meal_logs ml WHERE ml.athlete_id = u.id AND ml.xp_awarded = 1 AND ml.log_date >= ?), 0) * 5
              ) AS week_xp
       FROM coach_athletes ca
       JOIN users u ON u.id = ca.athlete_id
       LEFT JOIN athlete_game ag ON ag.user_id = u.id
       WHERE u.role = 'athlete'`,
      [since7, since7]
    );

    const byCat = {};
    LEAGUE_CATS.forEach((cat) => (byCat[cat] = []));
    rows.forEach((r) => {
      const cat = LEAGUE_CATS.includes(r.category) ? r.category : null;
      if (!cat) return;
      byCat[cat].push({
        id: r.id,
        name: fullName(r),
        coach_id: r.coach_id,
        xp: r.xp || 0,
        week_xp: r.week_xp || 0,
        level: Math.floor((r.xp || 0) / XP_PER_LEVEL) + 1,
        is_me: r.id === me,
        is_my_athlete: r.coach_id === me,
      });
    });

    const myLink = rows.find((r) => r.id === me);
    return res.json({
      categories: LEAGUE_CATS,
      my_category: myLink && LEAGUE_CATS.includes(myLink.category) ? myLink.category : null,
      leagues: byCat,
    });
  } catch (err) {
    console.error('Leagues error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

// ── Store & Orders ────────────────────────────────────────────────────────────

router.get('/store/:coachId', authMiddleware, async (req, res) => {
  try {
    const coachId = parseInt(req.params.coachId, 10);
    const coach = await dbAsync.get(
      "SELECT id, first_name, last_name FROM users WHERE id = ? AND role = 'coach'",
      [coachId]
    );
    if (!coach) return res.status(404).json({ error: 'فروشگاه یافت نشد.' });

    await ensureCoachDefaultProducts(coachId);
    const products = await dbAsync.all(
      'SELECT id, coach_id, name, price FROM store_products WHERE coach_id = ? ORDER BY id ASC',
      [coachId]
    );
    return res.json({
      store: {
        coach_id: coach.id,
        coach_name: fullName(coach),
        name: `فروشگاه ${fullName(coach)}`,
        products,
      },
    });
  } catch (err) {
    console.error('GET store error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.post('/store/products', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'coach') return res.status(403).json({ error: 'دسترسی فقط برای مربیان.' });
    const name = String(req.body.name || '').trim();
    const price = parseInt(req.body.price, 10);
    if (!name || isNaN(price) || price < 0) {
      return res.status(400).json({ error: 'نام و قیمت معتبر الزامی است.' });
    }
    const r = await dbAsync.run(
      'INSERT INTO store_products (coach_id, name, price) VALUES (?, ?, ?)',
      [req.user.id, name, price]
    );
    const product = await dbAsync.get('SELECT id, coach_id, name, price FROM store_products WHERE id = ?', [r.lastID]);
    return res.status(201).json({ product });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.delete('/store/products/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'coach') return res.status(403).json({ error: 'دسترسی فقط برای مربیان.' });
    const r = await dbAsync.run(
      'DELETE FROM store_products WHERE id = ? AND coach_id = ?',
      [req.params.id, req.user.id]
    );
    if (!r.changes) return res.status(404).json({ error: 'محصول یافت نشد.' });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.post('/orders', authMiddleware, async (req, res) => {
  try {
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (!rawItems.length) return res.status(400).json({ error: 'سبد خرید خالی است.' });

    const verifiedItems = [];
    let total = 0;
    for (const it of rawItems) {
      const qty = parseInt(it.qty, 10);
      if (isNaN(qty) || qty <= 0 || qty > 99) {
        return res.status(400).json({ error: 'تعداد محصول نامعتبر است.' });
      }
      const pid = parseInt(it.pid || it.id, 10);
      if (!pid) {
        return res.status(400).json({ error: 'شناسه محصول نامعتبر است.' });
      }
      const prod = await dbAsync.get('SELECT id, coach_id, name, price FROM store_products WHERE id = ?', [pid]);
      if (!prod) {
        return res.status(404).json({ error: 'محصول موردنظر در فروشگاه یافت نشد.' });
      }
      total += prod.price * qty;
      verifiedItems.push({ pid: prod.id, sid: prod.coach_id, name: prod.name, price: prod.price, qty });
    }

    const tracking = String(100000 + Math.floor(Math.random() * 900000));
    await dbAsync.run(
      'INSERT INTO store_orders (buyer_id, items_json, total, tracking_code) VALUES (?, ?, ?, ?)',
      [req.user.id, JSON.stringify(verifiedItems), total, tracking]
    );
    return res.status(201).json({ message: 'سفارش ثبت شد.', tracking_code: tracking, total, items: verifiedItems });
  } catch (err) {
    console.error('POST order error:', err);
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

// ── Athlete personal medals ───────────────────────────────────────────────────

router.get('/medals', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'athlete') return res.status(403).json({ error: 'دسترسی فقط برای ورزشکاران.' });
    const medals = await dbAsync.all(
      'SELECT id, title AS t, detail AS s FROM athlete_medals WHERE athlete_id = ? ORDER BY id ASC',
      [req.user.id]
    );
    return res.json({ medals });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

router.put('/medals', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'athlete') return res.status(403).json({ error: 'دسترسی فقط برای ورزشکاران.' });
    const list = Array.isArray(req.body.medals) ? req.body.medals : [];
    await dbAsync.run('DELETE FROM athlete_medals WHERE athlete_id = ?', [req.user.id]);
    for (const m of list) {
      const t = String(m.t || '').trim().slice(0, 80);
      const s = String(m.s || '').trim().slice(0, 80);
      if (t) {
        await dbAsync.run(
          'INSERT INTO athlete_medals (athlete_id, title, detail) VALUES (?, ?, ?)',
          [req.user.id, t, s]
        );
      }
    }
    const medals = await dbAsync.all(
      'SELECT id, title AS t, detail AS s FROM athlete_medals WHERE athlete_id = ? ORDER BY id ASC',
      [req.user.id]
    );
    return res.json({ medals });
  } catch (err) {
    return res.status(500).json({ error: 'خطای سرور.' });
  }
});

module.exports = router;
