(function () {
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeImg(url, fallback = './images/products/1.png') {
    if (!url || typeof url !== 'string') return fallback;
    const trimmed = url.trim();
    if (/^javascript:/i.test(trimmed)) return fallback;
    const mediaMatch = trimmed.match(/\/media\/.+$/);
    if (mediaMatch) return mediaMatch[0];
    if (trimmed.startsWith('/')) return trimmed;
    if (trimmed.startsWith('./') || trimmed.startsWith('../')) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return fallback;
  }

  function formatToman(value) {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '0 تومان';
    return `${Math.round(num).toLocaleString('en-US')} تومان`;
  }

  function formatNum(value) {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '0';
    return Math.round(num).toLocaleString('en-US');
  }

  let toastTimer = null;
  function showToast(message, type = 'info') {
    let el = document.getElementById('sano-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sano-toast';
      el.setAttribute('role', 'status');
      el.style.cssText =
        'position:fixed;bottom:84px;left:20px;z-index:99999;max-width:340px;padding:12px 18px;border-radius:16px;color:#fff;font-size:14px;border:1px solid rgba(255,255,255,0.28);backdrop-filter:blur(22px) saturate(185%);-webkit-backdrop-filter:blur(22px) saturate(185%);box-shadow:inset 0 1px 0.5px rgba(255,255,255,0.35),0 16px 36px -10px rgba(15,23,42,0.38);transition:opacity .2s ease,transform .2s ease;opacity:0;transform:translateY(8px);pointer-events:none;font-family:inherit;direction:rtl;text-align:right;';
      document.body.appendChild(el);
    }
    const bg =
      type === 'ok'
        ? 'rgba(22, 163, 74, 0.78)'
        : type === 'err'
        ? 'rgba(220, 38, 38, 0.78)'
        : 'rgba(15, 23, 42, 0.78)';
    el.style.background = bg;
    el.textContent = String(message ?? '');
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
    }, 3200);
  }

  async function apiFetch(path, options = {}) {
    const url = path.startsWith('http')
      ? path
      : path.startsWith('/')
      ? path
      : `/api/${path}`;
    const headers = { ...(options.headers || {}) };
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
  }

  let cachedUserPromise = null;
  function getCurrentUser(force = false) {
    if (!force && cachedUserPromise) return cachedUserPromise;
    cachedUserPromise = apiFetch('/api/account/auth/user/')
      .then(async (res) => (res.ok ? res.json() : null))
      .catch(() => null);
    return cachedUserPromise;
  }

  const ORDER_STATUS_FA = {
    awaiting_payment: 'در انتظار پرداخت',
    paid: 'پرداخت شده',
    shipping: 'در حال ارسال',
    delivered: 'تحویل داده شده',
    cancelled: 'لغو شده',
    returned: 'مرجوع شده',
  };

  async function syncHeaderAuth() {
    const user = await getCurrentUser();
    const loginBtns = document.querySelectorAll('#login-btn, .sano-login-link');
    const accountBtns = document.querySelectorAll('#account-btn');
    if (user) {
      loginBtns.forEach((el) => {
        el.classList.add('hidden');
        el.classList.remove('flex', 'flex-center');
      });
      accountBtns.forEach((el) => {
        el.classList.remove('hidden');
        el.classList.add('flex-center');
      });
    } else {
      loginBtns.forEach((el) => {
        el.classList.remove('hidden');
        el.classList.add('flex-center');
      });
      accountBtns.forEach((el) => {
        el.classList.add('hidden');
        el.classList.remove('flex', 'flex-center');
      });
    }
    return user;
  }

  async function logoutUser(redirectTo = './index.html') {
    try {
      await apiFetch('/api/account/logout/', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    cachedUserPromise = null;
    try {
      localStorage.removeItem('access');
      localStorage.removeItem('refresh');
      localStorage.removeItem('refresh_token');
    } catch {
      // ignore
    }
    window.location.href = redirectTo;
  }

  window.SanoRuntime = {
    esc,
    safeImg,
    formatToman,
    formatNum,
    showToast,
    apiFetch,
    getCurrentUser,
    syncHeaderAuth,
    logoutUser,
    ORDER_STATUS_FA,
  };

  document.addEventListener('DOMContentLoaded', () => {
    syncHeaderAuth();
    // Wire login buttons anywhere in header to login.html
    document.querySelectorAll('#login-btn').forEach((btn) => {
      if (!btn.closest('a')) {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          window.location.href = './login.html';
        });
      }
    });
    document.addEventListener('click', (e) => {
      const logoutTarget = e.target.closest?.('#logout-btn');
      if (logoutTarget) {
        e.preventDefault();
        logoutUser('./index.html');
      }
    });

    // Populate desktop Categories megamenu from live backend APIs
    async function populateMegaMenu() {
      const catList = document.querySelector('.megamenu_category');
      const leftPane = document.querySelector('.megamenu_left');
      if (!catList || !leftPane) return;
      if (catList.children.length > 0) return;
      try {
        const [catsRes, prodsRes] = await Promise.all([
          apiFetch('/api/market/categories/'),
          apiFetch('/api/market/products/'),
        ]);
        const categories = catsRes.ok ? await catsRes.json() : [];
        const prodData = prodsRes.ok ? await prodsRes.json() : { results: [] };
        const products = Array.isArray(prodData?.results) ? prodData.results : [];
        if (!Array.isArray(categories) || categories.length === 0) return;

        catList.innerHTML = categories
          .map(
            (cat, idx) =>
              `<li class="megamenu_category-item${idx === 0 ? ' active' : ''}">` +
              `<a href="shop.html?category=${encodeURIComponent(cat.key)}" class="block w-full">${esc(cat.label)}</a>` +
              `</li>`
          )
          .join('');

        const panelsHtml = categories
          .map((cat, idx) => {
            const matched = products.filter((p) => p.category === cat.key);
            const itemsHtml =
              matched.length > 0
                ? `<div class="mm-grid">` +
                  matched
                    .slice(0, 6)
                    .map(
                      (p) =>
                        `<a href="product-details.html?id=${encodeURIComponent(p.id)}" class="mm-item">` +
                        `<img src="${esc(safeImg(p.images?.[0]?.image_url))}" alt="${esc(p.name)}" class="mm-thumb" />` +
                        `<div class="mm-meta">` +
                        `<p class="mm-title">${esc(p.name)}</p>` +
                        `<p class="mm-price">${formatToman(p.offer_price ?? p.price)}</p>` +
                        `</div></a>`
                    )
                    .join('') +
                  `</div>`
                : `<p class="text-sm text-gray-500 dark:text-gray-400 mt-4">برای مشاهده تمام کالاهای «${esc(cat.label)}» روی مشاهده همه کلیک کنید.</p>`;

            return (
              `<div class="megamenu_left-item${idx === 0 ? ' active' : ''}">` +
              `<div class="mm-head">` +
              `<h4 class="font-DanaDemiBold text-base">${esc(cat.label)}</h4>` +
              `<a href="shop.html?category=${encodeURIComponent(cat.key)}" class="text-blue-600 dark:text-blue-400 text-xs whitespace-nowrap">مشاهده همه ←</a>` +
              `</div>` +
              itemsHtml +
              `</div>`
            );
          })
          .join('');

        leftPane.innerHTML = panelsHtml;

        const catItems = catList.querySelectorAll('.megamenu_category-item');
        const panelItems = leftPane.querySelectorAll('.megamenu_left-item');
        catItems.forEach((item, idx) => {
          item.addEventListener('mouseenter', () => {
            catItems.forEach((el) => el.classList.remove('active'));
            panelItems.forEach((el) => el.classList.remove('active'));
            item.classList.add('active');
            panelItems[idx]?.classList.add('active');
          });
        });
      } catch {
        // leave empty safely on network failure
      }
    }
    populateMegaMenu();

    // Subtle Liquid Glass cursor sheen on desktop hover (respects reduced motion)
    const canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (canHover && !reducedMotion) {
      let sheenRaf = 0;
      document.addEventListener(
        'pointermove',
        (e) => {
          const card = e.target?.closest?.('.product-card');
          if (!card) return;
          if (sheenRaf) cancelAnimationFrame(sheenRaf);
          sheenRaf = requestAnimationFrame(() => {
            const rect = card.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            card.style.setProperty('--mx', `${x.toFixed(1)}%`);
            card.style.setProperty('--my', `${y.toFixed(1)}%`);
          });
        },
        { passive: true }
      );
    }
  });
})();
