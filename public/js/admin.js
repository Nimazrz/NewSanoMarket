let accessToken = null;

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatPrice(val) {
  return `${Number(val ?? 0).toLocaleString('en-US')} تومان`;
}

let toastTimer = null;
function toast(message, type = 'info') {
  const el = document.getElementById('admin-toast');
  if (!el) return;
  el.textContent = message;
  el.className = `toast open ${type === 'err' ? 'err' : type === 'ok' ? 'ok' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('open'), 3000);
}

async function req(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(path, { ...options, headers, credentials: 'include' });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || data?.detail || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const state = {
  authed: false,
  tab: 'overview',
  search: '',
  overview: null,
  users: [],
  products: [],
  orders: [],
  comments: [],
  ratings: [],
  addresses: [],
  categories: [],
  statuses: [],
};

const TABS = [
  { key: 'overview', label: 'نمای کلی' },
  { key: 'users', label: 'کاربران' },
  { key: 'products', label: 'محصولات' },
  { key: 'orders', label: 'سفارش‌ها' },
  { key: 'feedback', label: 'نظرات و امتیازها' },
  { key: 'addresses', label: 'آدرس‌ها' },
];

async function bootstrap() {
  try {
    state.overview = await req('/api/admin/overview/');
    state.categories = state.overview.categories || [];
    state.statuses = state.overview.order_statuses || [];
    state.authed = true;
    await loadCurrentTab();
  } catch (err) {
    state.authed = false;
    renderLogin(err.status === 403 ? 'این حساب دسترسی ادمین (staff) ندارد.' : '');
  }
}

function renderLogin(errorText = '') {
  const root = document.getElementById('admin-root');
  root.innerHTML = `
    <div class="login-shell">
      <div class="login-card">
        <h1>پنل ادمین دیتابیس سانومارکت</h1>
        <p>برای مدیریت مستقیم کاربران، محصولات، سفارش‌ها و جداول وارد حساب ادمین شوید.</p>
        ${errorText ? `<div class="err-msg">${esc(errorText)}</div>` : ''}
        <form id="admin-login-form">
          <div class="field">
            <label for="adm-phone">شماره موبایل ادمین</label>
            <input id="adm-phone" class="input tabular" required value="09120000001" />
          </div>
          <div class="field">
            <label for="adm-pass">رمز عبور</label>
            <input id="adm-pass" class="input" type="password" required placeholder="رمز عبور ادمین" />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%">ورود به پنل ادمین</button>
        </form>
        <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;font-size:0.82rem" class="muted">
          <span>حساب آزمایشی: <span class="mono">09120000001 / seller1234</span></span>
          <a href="/">بازگشت به فروشگاه</a>
        </div>
      </div>
    </div>`;

  document.getElementById('admin-login-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const data = await req('/api/token/', {
        method: 'POST',
        body: JSON.stringify({
          phone: document.getElementById('adm-phone').value.trim(),
          password: document.getElementById('adm-pass').value,
        }),
      });
      accessToken = data.access;
      await bootstrap();
      if (state.authed) toast('با موفقیت وارد پنل ادمین شدید.', 'ok');
    } catch (err) {
      renderLogin(err.message);
    }
  });
}

async function loadCurrentTab() {
  state.overview = await req('/api/admin/overview/');
  state.categories = state.overview.categories || [];
  state.statuses = state.overview.order_statuses || [];
  if (state.tab === 'users') state.users = await req('/api/admin/users/');
  if (state.tab === 'products') state.products = await req('/api/admin/products/');
  if (state.tab === 'orders') state.orders = await req('/api/admin/orders/');
  if (state.tab === 'feedback') {
    const [c, r] = await Promise.all([req('/api/admin/comments/'), req('/api/admin/ratings/')]);
    state.comments = c;
    state.ratings = r;
  }
  if (state.tab === 'addresses') state.addresses = await req('/api/admin/addresses/');
  renderShell();
}

function tabLabel(key) {
  return TABS.find((t) => t.key === key)?.label || key;
}

function renderShell() {
  const root = document.getElementById('admin-root');
  const counts = state.overview?.counts || {};
  const countMap = {
    users: counts.users,
    products: counts.products,
    orders: counts.orders,
    feedback: (counts.comments || 0) + (counts.ratings || 0),
    addresses: counts.addresses,
  };

  root.innerHTML = `
    <div class="admin-shell">
      <aside class="sidebar">
        <div class="sidebar-brand">مدیریت دیتابیس سانومارکت</div>
        <nav class="side-nav" aria-label="جداول دیتابیس">
          ${TABS.map(
            (t) => `<button type="button" class="side-btn ${state.tab === t.key ? 'active' : ''}" data-admin-tab="${t.key}">
              <span>${esc(t.label)}</span>
              ${countMap[t.key] !== undefined ? `<span class="tabular muted">${countMap[t.key]}</span>` : ''}
            </button>`,
          ).join('')}
        </nav>
        <div class="side-foot">
          <a href="/" class="btn btn-secondary btn-sm" style="width:100%">مشاهده فروشگاه</a>
          <a href="/api" class="btn btn-secondary btn-sm" style="width:100%">فهرست JSON APIها</a>
          <button type="button" class="btn btn-danger btn-sm" id="adm-logout-btn" style="width:100%">خروج</button>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="breadcrumb">سانومارکت / پنل ادمین / ${esc(tabLabel(state.tab))}</div>
          <div class="topbar-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="adm-refresh-btn">بروزرسانی</button>
          </div>
        </header>
        <main class="content" id="admin-content"></main>
      </div>
    </div>`;

  root.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.tab = btn.dataset.adminTab;
      state.search = '';
      await loadCurrentTab();
    });
  });

  document.getElementById('adm-refresh-btn')?.addEventListener('click', async () => {
    await loadCurrentTab();
    toast('داده‌ها بروزرسانی شد.', 'ok');
  });

  document.getElementById('adm-logout-btn')?.addEventListener('click', async () => {
    try {
      await req('/api/account/logout/', { method: 'POST' });
    } catch {
      // ignore
    }
    accessToken = null;
    state.authed = false;
    renderLogin();
  });

  const content = document.getElementById('admin-content');
  if (state.tab === 'overview') renderOverview(content);
  if (state.tab === 'users') renderUsers(content);
  if (state.tab === 'products') renderProducts(content);
  if (state.tab === 'orders') renderOrders(content);
  if (state.tab === 'feedback') renderFeedback(content);
  if (state.tab === 'addresses') renderAddresses(content);
}

function renderOverview(container) {
  const c = state.overview.counts;
  const m = state.overview.metrics;
  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">محصولات</div><div class="kpi-value tabular">${c.products}</div></div>
      <div class="kpi"><div class="kpi-label">کاربران</div><div class="kpi-value tabular">${c.users}</div></div>
      <div class="kpi"><div class="kpi-label">سفارش‌ها</div><div class="kpi-value tabular">${c.orders}</div></div>
      <div class="kpi"><div class="kpi-label">درآمد سفارش‌های پرداخت‌شده</div><div class="kpi-value tabular">${esc(formatPrice(m.paid_revenue))}</div></div>
    </div>
    <div class="panel">
      <div class="panel-head"><h2>خلاصه جداول دیتابیس</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>جدول</th><th>تعداد رکورد</th><th>توضیح</th></tr></thead>
          <tbody>
            <tr><td>کاربران</td><td class="tabular">${c.users}</td><td class="muted">خریداران، فروشندگان و ادمین‌ها</td></tr>
            <tr><td>محصولات</td><td class="tabular">${c.products}</td><td class="muted">کالاهای دارای موجودی کم (≤5): <span class="tabular">${m.low_stock_products}</span></td></tr>
            <tr><td>سفارش‌ها</td><td class="tabular">${c.orders}</td><td class="muted">سفارش‌های پرداخت‌شده: <span class="tabular">${m.paid_orders}</span></td></tr>
            <tr><td>دیدگاه‌ها</td><td class="tabular">${c.comments}</td><td class="muted">نظرات ثبت‌شده روی محصولات</td></tr>
            <tr><td>امتیازها</td><td class="tabular">${c.ratings}</td><td class="muted">امتیاز ۱ تا ۵ کاربران</td></tr>
            <tr><td>آدرس‌ها</td><td class="tabular">${c.addresses}</td><td class="muted">نشانی‌های ارسال سفارش</td></tr>
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderUsers(container) {
  const q = state.search.toLowerCase();
  const rows = state.users.filter(
    (u) => !q || u.phone.includes(q) || `${u.first_name} ${u.last_name}`.toLowerCase().includes(q),
  );

  container.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>افزودن کاربر جدید</h2></div>
      <div class="panel-body">
        <form id="adm-add-user" class="form-row">
          <div class="field" style="margin:0"><label for="au-first">نام</label><input id="au-first" class="input" required /></div>
          <div class="field" style="margin:0"><label for="au-last">نام خانوادگی</label><input id="au-last" class="input" required /></div>
          <div class="field" style="margin:0"><label for="au-phone">موبایل</label><input id="au-phone" class="input tabular" required maxlength="11" /></div>
          <div class="field" style="margin:0"><label for="au-pass">رمز عبور</label><input id="au-pass" class="input" type="password" required /></div>
          <button type="submit" class="btn btn-primary">ثبت کاربر</button>
        </form>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h2>لیست کاربران (${rows.length})</h2>
        <input id="adm-search-users" class="input" style="max-width:240px" placeholder="جستجو نام یا موبایل…" value="${esc(state.search)}" />
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>نام</th><th>موبایل</th><th>فروشنده</th><th>ادمین</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (u) => `<tr>
                  <td class="tabular">${u.id}</td>
                  <td>${esc(u.first_name)} ${esc(u.last_name)}</td>
                  <td class="mono">${esc(u.phone)}</td>
                  <td><button type="button" class="btn btn-secondary btn-sm" data-toggle-seller="${u.id}" data-val="${!u.is_seller}">${u.is_seller ? 'بله' : 'خیر'}</button></td>
                  <td>${u.is_staff ? '<span class="ok-txt">ادمین</span>' : '<span class="muted">عادی</span>'}</td>
                  <td><button type="button" class="btn btn-secondary btn-sm" data-toggle-active="${u.id}" data-val="${!u.is_active}">${u.is_active ? 'فعال' : 'غیرفعال'}</button></td>
                  <td><button type="button" class="btn btn-danger btn-sm" data-del-user="${u.id}">حذف</button></td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;

  document.getElementById('adm-search-users')?.addEventListener('input', (ev) => {
    state.search = ev.target.value;
    renderUsers(container);
    const inp = document.getElementById('adm-search-users');
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  });

  document.getElementById('adm-add-user')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await req('/api/admin/users/', {
        method: 'POST',
        body: JSON.stringify({
          first_name: document.getElementById('au-first').value.trim(),
          last_name: document.getElementById('au-last').value.trim(),
          phone: document.getElementById('au-phone').value.trim(),
          password: document.getElementById('au-pass').value,
        }),
      });
      toast('کاربر جدید اضافه شد.', 'ok');
      await loadCurrentTab();
    } catch (err) {
      toast(err.message, 'err');
    }
  });

  container.querySelectorAll('[data-toggle-seller]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await req(`/api/admin/users/${btn.dataset.toggleSeller}/`, {
          method: 'PATCH',
          body: JSON.stringify({ is_seller: btn.dataset.val === 'true' }),
        });
        await loadCurrentTab();
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });

  container.querySelectorAll('[data-toggle-active]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await req(`/api/admin/users/${btn.dataset.toggleActive}/`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: btn.dataset.val === 'true' }),
        });
        await loadCurrentTab();
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });

  container.querySelectorAll('[data-del-user]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await req(`/api/admin/users/${btn.dataset.delUser}/`, { method: 'DELETE' });
        toast('کاربر حذف شد.', 'ok');
        await loadCurrentTab();
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });
}

function renderProducts(container) {
  const catLabel = (k) => state.categories.find((c) => c.key === k)?.label || k;

  container.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>افزودن محصول جدید</h2></div>
      <div class="panel-body">
        <form id="adm-add-product" class="form-row">
          <div class="field" style="margin:0"><label for="ap-name">نام محصول</label><input id="ap-name" class="input" required /></div>
          <div class="field" style="margin:0">
            <label for="ap-cat">دسته‌بندی</label>
            <select id="ap-cat" class="select">
              ${state.categories.map((c) => `<option value="${esc(c.key)}">${esc(c.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="margin:0"><label for="ap-price">قیمت</label><input id="ap-price" class="input tabular" type="number" min="1" required /></div>
          <div class="field" style="margin:0"><label for="ap-offer">تخفیف (%)</label><input id="ap-offer" class="input tabular" type="number" min="0" max="100" value="0" /></div>
          <div class="field" style="margin:0"><label for="ap-inv">موجودی</label><input id="ap-inv" class="input tabular" type="number" min="0" value="10" required /></div>
          <button type="submit" class="btn btn-primary">ثبت محصول</button>
        </form>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>لیست محصولات (${state.products.length})</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>نام</th><th>دسته‌بندی</th><th>قیمت</th><th>تخفیف</th><th>موجودی</th><th>فروش</th><th>عملیات</th></tr></thead>
          <tbody>
            ${state.products
              .map(
                (p) => `<tr>
                  <td class="tabular">${p.id}</td>
                  <td><strong>${esc(p.name)}</strong></td>
                  <td class="muted">${esc(catLabel(p.category))}</td>
                  <td class="tabular"><input class="input tabular" style="width:92px;min-height:32px" type="number" min="1" value="${p.price}" data-p-price="${p.id}" /></td>
                  <td class="tabular"><input class="input tabular" style="width:68px;min-height:32px" type="number" min="0" max="100" value="${p.offer ?? 0}" data-p-offer="${p.id}" /></td>
                  <td class="tabular"><input class="input tabular" style="width:68px;min-height:32px" type="number" min="0" value="${p.inventory}" data-p-inv="${p.id}" /></td>
                  <td class="tabular">${p.sold_count ?? 0}</td>
                  <td style="display:flex;gap:6px">
                    <button type="button" class="btn btn-secondary btn-sm" data-save-prod="${p.id}">ذخیره</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-prod="${p.id}">حذف</button>
                  </td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;

  document.getElementById('adm-add-product')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await req('/api/admin/products/', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('ap-name').value.trim(),
          category: document.getElementById('ap-cat').value,
          price: Number(document.getElementById('ap-price').value),
          offer: Number(document.getElementById('ap-offer').value) || null,
          inventory: Number(document.getElementById('ap-inv').value),
        }),
      });
      toast('محصول ثبت شد.', 'ok');
      await loadCurrentTab();
    } catch (err) {
      toast(err.message, 'err');
    }
  });

  container.querySelectorAll('[data-save-prod]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.saveProd;
      const price = Number(container.querySelector(`[data-p-price="${id}"]`).value);
      const offer = Number(container.querySelector(`[data-p-offer="${id}"]`).value) || null;
      const inventory = Number(container.querySelector(`[data-p-inv="${id}"]`).value);
      try {
        await req(`/api/admin/products/${id}/`, {
          method: 'PATCH',
          body: JSON.stringify({ price, offer, inventory }),
        });
        toast(`محصول #${id} ذخیره شد.`, 'ok');
        await loadCurrentTab();
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });

  container.querySelectorAll('[data-del-prod]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await req(`/api/admin/products/${btn.dataset.delProd}/`, { method: 'DELETE' });
        toast('محصول حذف شد.', 'ok');
        await loadCurrentTab();
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });
}

function renderOrders(container) {
  if (state.orders.length === 0) {
    container.innerHTML = `<div class="panel"><div class="panel-body muted">هنوز سفارشی در دیتابیس ثبت نشده است.</div></div>`;
    return;
  }

  container.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>لیست سفارش‌ها (${state.orders.length})</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>خریدار</th><th>موبایل</th><th>مبلغ کل</th><th>اقلام</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>
            ${state.orders
              .map(
                (o) => `<tr>
                  <td class="tabular">#${o.id}</td>
                  <td>${esc(o.first_name)} ${esc(o.last_name)}</td>
                  <td class="mono">${esc(o.phone)}</td>
                  <td class="tabular">${esc(formatPrice(o.total_price))}</td>
                  <td class="tabular">${(o.items || []).length}</td>
                  <td>
                    <select class="select" style="min-height:32px;min-width:140px" data-order-status="${o.id}">
                      ${state.statuses.map((s) => `<option value="${esc(s.key)}" ${o.status === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
                    </select>
                  </td>
                  <td><button type="button" class="btn btn-danger btn-sm" data-del-order="${o.id}">حذف</button></td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;

  container.querySelectorAll('[data-order-status]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      try {
        await req(`/api/admin/orders/${sel.dataset.orderStatus}/`, {
          method: 'PATCH',
          body: JSON.stringify({ status: sel.value }),
        });
        toast('وضعیت سفارش بروزرسانی شد.', 'ok');
        await loadCurrentTab();
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });

  container.querySelectorAll('[data-del-order]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await req(`/api/admin/orders/${btn.dataset.delOrder}/`, { method: 'DELETE' });
        toast('سفارش حذف شد.', 'ok');
        await loadCurrentTab();
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });
}

function renderFeedback(container) {
  container.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>دیدگاه‌ها (${state.comments.length})</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>محصول</th><th>کاربر</th><th>عنوان</th><th>متن</th><th>عملیات</th></tr></thead>
          <tbody>
            ${
              state.comments.length > 0
                ? state.comments
                    .map(
                      (c) => `<tr>
                        <td class="tabular">${c.id}</td>
                        <td>${esc(c.product_name)}</td>
                        <td class="mono">${esc(c.user_phone)}</td>
                        <td>${esc(c.title)}</td>
                        <td class="muted">${esc(c.text)}</td>
                        <td><button type="button" class="btn btn-danger btn-sm" data-del-comment="${c.id}">حذف</button></td>
                      </tr>`,
                    )
                    .join('')
                : '<tr><td colspan="6" class="muted">دیدگاهی وجود ندارد.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>امتیازها (${state.ratings.length})</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>محصول</th><th>کاربر</th><th>ستاره</th><th>عملیات</th></tr></thead>
          <tbody>
            ${
              state.ratings.length > 0
                ? state.ratings
                    .map(
                      (r) => `<tr>
                        <td class="tabular">${r.id}</td>
                        <td>${esc(r.product_name)}</td>
                        <td class="mono">${esc(r.user_phone)}</td>
                        <td class="tabular">${r.stars} / 5</td>
                        <td><button type="button" class="btn btn-danger btn-sm" data-del-rating="${r.id}">حذف</button></td>
                      </tr>`,
                    )
                    .join('')
                : '<tr><td colspan="5" class="muted">امتیازی وجود ندارد.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>`;

  container.querySelectorAll('[data-del-comment]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await req(`/api/admin/comments/${btn.dataset.delComment}/`, { method: 'DELETE' });
      toast('دیدگاه حذف شد.', 'ok');
      await loadCurrentTab();
    });
  });

  container.querySelectorAll('[data-del-rating]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await req(`/api/admin/ratings/${btn.dataset.delRating}/`, { method: 'DELETE' });
      toast('امتیاز حذف شد.', 'ok');
      await loadCurrentTab();
    });
  });
}

function renderAddresses(container) {
  container.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>آدرس‌های ثبت‌شده (${state.addresses.length})</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>کاربر</th><th>استان / شهر</th><th>کد پستی</th><th>نشانی</th><th>عملیات</th></tr></thead>
          <tbody>
            ${
              state.addresses.length > 0
                ? state.addresses
                    .map(
                      (a) => `<tr>
                        <td class="tabular">${a.id}</td>
                        <td class="mono">${esc(a.user_phone)}</td>
                        <td>${esc(a.province)}، ${esc(a.city)}</td>
                        <td class="mono">${esc(a.postal_code)}</td>
                        <td class="muted">${esc(a.address)}</td>
                        <td><button type="button" class="btn btn-danger btn-sm" data-del-addr="${a.id}">حذف</button></td>
                      </tr>`,
                    )
                    .join('')
                : '<tr><td colspan="6" class="muted">آدرسی وجود ندارد.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>`;

  container.querySelectorAll('[data-del-addr]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await req(`/api/admin/addresses/${btn.dataset.delAddr}/`, { method: 'DELETE' });
      toast('آدرس حذف شد.', 'ok');
      await loadCurrentTab();
    });
  });
}

bootstrap();
