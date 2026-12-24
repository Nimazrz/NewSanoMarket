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
                        `<img loading="lazy" decoding="async" src="${esc(safeImg(p.images?.[0]?.image_url))}" alt="${esc(p.name)}" class="mm-thumb" />` +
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

    // Hint async decoding on images and lazy-load non-hero/offscreen images
    document.querySelectorAll('img').forEach((img) => {
      if (img.closest('.header-slider .swiper-slide:first-child') || img.closest('header')) return;
      if (!img.hasAttribute('decoding')) img.setAttribute('decoding', 'async');
      if (!img.hasAttribute('loading')) img.setAttribute('loading', 'lazy');
    });

    // Mark active tab inside mobile floating bottom dock for the Liquid Glass lens pill
    const currentFile = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    document.querySelectorAll('.bottom-navbar a[href]').forEach((link) => {
      const href = (link.getAttribute('href') || '').split('?')[0].split('/').pop().toLowerCase();
      if (href && href === currentFile) {
        link.classList.add('lg-dock-active');
        const li = link.closest('li');
        if (li) li.classList.add('lg-dock-active');
      }
    });

    // Apple Dynamic Island morphing header on scroll (desktop) + clean scroll state
    let isMorphCollapsed = false;

    function getHeaderEls() {
      const hdr = document.querySelector('header.header');
      if (!hdr) return null;
      const container = hdr.querySelector(':scope > .container');
      if (!container) return null;
      const topRow = container.querySelector(':scope > div:first-child');
      const navPill = container.querySelector(':scope > div:last-child');
      if (!topRow || !navPill) return null;
      const navList = navPill.querySelector(':scope > ul');
      const searchBox = topRow.querySelector('.search-btn-open');
      const searchWrap = searchBox ? searchBox.parentElement : null;
      const logo = topRow.querySelector(':scope > a');
      const actionsWrap = topRow.querySelector(':scope > div:last-child');
      return { hdr, container, topRow, navPill, navList, searchWrap, searchBox, logo, actionsWrap };
    }

    function computeMorphOffsets() {
      const els = getHeaderEls();
      const root = document.documentElement;
      if (!els || window.innerWidth < 1024) {
        root.style.removeProperty('--lg-nav-compact-w');
        root.style.removeProperty('--lg-nav-dx');
        root.style.removeProperty('--lg-nav-dy');
        root.style.removeProperty('--lg-search-dx');
        root.style.removeProperty('--lg-actions-dx');
        root.style.removeProperty('--lg-filter-left');
        root.style.removeProperty('--lg-filter-top');
        root.style.removeProperty('--lg-filter-popover-right');
        root.style.removeProperty('--lg-filter-popover-top');
        return;
      }
      const { topRow, navPill, navList, searchWrap, searchBox, actionsWrap } = els;
      if (!topRow || !navList || !searchWrap || !searchBox || !actionsWrap) return;

      const wasCollapsed = root.classList.contains('lg-scrolled');
      const wasExpanded = root.classList.contains('lg-search-expanded');
      const actionsBtns = Array.from(actionsWrap.querySelectorAll(':scope > button'));
      const animEls = [navPill, navList, searchWrap, searchBox, ...actionsBtns];

      // Zero transforms & transitions directly so NO stale animation/resize value can contaminate measurements
      root.classList.add('lg-measuring');
      const prevTransitions = animEls.map((el) => el.style.transition);
      animEls.forEach((el) => {
        el.style.transition = 'none';
      });
      root.style.setProperty('--lg-nav-dx', '0px');
      root.style.setProperty('--lg-nav-dy', '0px');
      root.style.setProperty('--lg-search-dx', '0px');
      root.style.setProperty('--lg-actions-dx', '0px');

      // 1) Measure resting un-scrolled geometry (pure layout positions relative to sticky topbar)
      root.classList.remove('lg-scrolled', 'lg-search-expanded');
      void root.offsetWidth;

      const topRowOffsetTop = topRow.offsetTop;
      const searchBoxRestHeight = searchBox.offsetHeight || 46;
      const searchWrapLeft = searchWrap.getBoundingClientRect().left;
      const navRestTop = navPill.offsetTop;

      // 2) Apply compact scrolled layout to measure TRUE compact pill & action button sizes
      root.classList.add('lg-scrolled');
      void root.offsetWidth;

      const compactUlW = Math.ceil(navList.getBoundingClientRect().width);
      const visibleBtns = actionsBtns.filter((b) => getComputedStyle(b).display !== 'none');
      // actionsWrap itself is NEVER transformed, so its left edge and button offsetWidths are 100% immune to stale transforms
      const unshiftedActionsLeft = Math.round(actionsWrap.getBoundingClientRect().left);
      const wrapGap = parseFloat(getComputedStyle(actionsWrap).columnGap) || 12;
      const trueActionsW = Math.ceil(
        visibleBtns.reduce((sum, b) => sum + b.offsetWidth, 0) +
          Math.max(0, visibleBtns.length - 1) * wrapGap
      );

      const vw = window.innerWidth;
      const pillSidePad = vw < 1200 ? 22 : 28;
      const compactNavW = Math.max(compactUlW + pillSidePad, 340);
      const compactNavH = 48; // exact CSS scrolled height of navPill

      // Vertical glide so compact 48px navPill shares the EXACT pixel centerline of the 46px search & 44px actions
      const sideAnchorCenterOffset = topRowOffsetTop + topRow.offsetHeight / 2;
      const searchCenterOffset = topRowOffsetTop + searchBox.offsetTop + searchBoxRestHeight / 2;
      const targetCenterY = Math.round((sideAnchorCenterOffset + searchCenterOffset) / 2);
      const navDy = Math.round(targetCenterY - (navRestTop + compactNavH / 2));

      const gap = vw < 1200 ? 10 : 12;
      const searchCircleW = 46;
      const safeMargin = 16;
      const filterChip = document.getElementById('sano-filter-chip');
      const filterChipW = filterChip ? Math.max(filterChip.offsetWidth || 104, 96) : 0;

      // Ideal horizontal center sits right where the logo sat
      const centerX = vw / 2;
      let pillLeft = centerX - compactNavW / 2;
      let pillRight = centerX + compactNavW / 2;
      let actionsLeft = pillLeft - gap - trueActionsW;
      let searchLeft = pillRight + gap;
      let searchRight = searchLeft + searchCircleW;
      const rightClusterEnd = filterChip ? searchRight + gap + filterChipW : searchRight;

      // Viewport safety clamp so buttons (and shop filter pill) never clip off-screen on narrow 1024px laptops
      let navDx = 0;
      if (actionsLeft < safeMargin) {
        navDx = Math.round(safeMargin - actionsLeft);
      } else if (rightClusterEnd > vw - safeMargin) {
        navDx = Math.round(vw - safeMargin - rightClusterEnd);
      }
      pillLeft += navDx;
      pillRight += navDx;
      actionsLeft += navDx;
      searchLeft += navDx;
      searchRight += navDx;

      const searchDx = Math.round(searchLeft - searchWrapLeft);
      const actionsDx = Math.round(actionsLeft - unshiftedActionsLeft);

      const filterLeft = Math.round(searchRight + gap);
      const filterTop = Math.round(targetCenterY - 22);
      const filterPopoverRight = Math.max(safeMargin, Math.round(vw - (filterLeft + filterChipW)));
      const filterPopoverTop = Math.round(targetCenterY + 34);

      // Restore scroll/expanded state, apply final vars, flush layout, then restore transitions
      if (!wasCollapsed) {
        root.classList.remove('lg-scrolled', 'lg-search-expanded');
      } else if (wasExpanded) {
        root.classList.add('lg-search-expanded');
      }

      root.style.setProperty('--lg-nav-compact-w', `${compactNavW}px`);
      root.style.setProperty('--lg-nav-dx', `${navDx}px`);
      root.style.setProperty('--lg-nav-dy', `${navDy}px`);
      root.style.setProperty('--lg-search-dx', `${searchDx}px`);
      root.style.setProperty('--lg-actions-dx', `${actionsDx}px`);
      if (filterChip) {
        root.style.setProperty('--lg-filter-left', `${filterLeft}px`);
        root.style.setProperty('--lg-filter-top', `${filterTop}px`);
        root.style.setProperty('--lg-filter-popover-right', `${filterPopoverRight}px`);
        root.style.setProperty('--lg-filter-popover-top', `${filterPopoverTop}px`);
      }
      offsetsReady = true;

      void root.offsetWidth;
      animEls.forEach((el, i) => {
        el.style.transition = prevTransitions[i];
      });
      root.classList.remove('lg-measuring');
    }

    const shopFiltersEl = document.getElementById('sano-shop-filters');
    let filterChipEl = document.getElementById('sano-filter-chip');
    if (shopFiltersEl && !filterChipEl) {
      filterChipEl = document.createElement('button');
      filterChipEl.id = 'sano-filter-chip';
      filterChipEl.type = 'button';
      filterChipEl.setAttribute('aria-expanded', 'false');
      filterChipEl.setAttribute('aria-controls', 'sano-shop-filters');
      filterChipEl.innerHTML =
        '<svg class="sano-fc-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>' +
        '<circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/>' +
        '</svg>' +
        '<span>فیلترها</span>' +
        '<svg class="sano-fc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="m6 9 6 6 6-6"/></svg>';
      document.body.appendChild(filterChipEl);
      filterChipEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const root = document.documentElement;
        if (!root.classList.contains('lg-scrolled')) return;
        collapseExpandedSearch();
        const open = root.classList.toggle('lg-filter-open');
        filterChipEl.setAttribute('aria-expanded', String(open));
      });
    }

    function closeFilterPopover() {
      document.documentElement.classList.remove('lg-filter-open');
      if (filterChipEl) filterChipEl.setAttribute('aria-expanded', 'false');
    }

    const headerEl = document.querySelector('header.header');
    let offsetsReady = false;

    function syncHeaderScroll() {
      const y = window.scrollY;
      // Trigger immediately on the very first scroll movement with tight hysteresis
      const shouldCollapse = isMorphCollapsed ? y > 2 : y > 8;
      if (shouldCollapse === isMorphCollapsed) return;
      isMorphCollapsed = shouldCollapse;
      if (shouldCollapse && !offsetsReady) {
        computeMorphOffsets();
      } else if (!shouldCollapse) {
        document.documentElement.classList.remove('lg-search-expanded');
        closeFilterPopover();
      }
      document.documentElement.classList.toggle('lg-scrolled', isMorphCollapsed);
      if (headerEl) headerEl.classList.toggle('is-scrolled', isMorphCollapsed);
    }

    function collapseExpandedSearch() {
      document.documentElement.classList.remove('lg-search-expanded');
      document.querySelector('.search-modal')?.classList.remove('active');
      document.querySelector('.search-overlay')?.classList.remove('active');
      document.querySelector('.search-btn-open')?.classList.remove('active');
    }

    // Precompute offsets ahead of time so scroll NEVER forces a layout reflow
    computeMorphOffsets();
    setTimeout(computeMorphOffsets, 150);
    setTimeout(computeMorphOffsets, 500);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(computeMorphOffsets).catch(() => {});
    }
    syncHeaderAuth().finally(() => {
      requestAnimationFrame(computeMorphOffsets);
    });
    syncHeaderScroll();

    let resizeTimer = 0;
    window.addEventListener(
      'resize',
      () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          computeMorphOffsets();
          syncHeaderScroll();
        }, 80);
      },
      { passive: true }
    );

    window.addEventListener('scroll', syncHeaderScroll, { passive: true });

    // Capture-phase click handler intercepts legacy app.js full-screen blur overlay while scrolled
    document.addEventListener(
      'click',
      (e) => {
        const searchTrigger = e.target?.closest?.('.search-btn-open');
        const root = document.documentElement;
        if (searchTrigger && root.classList.contains('lg-scrolled') && window.innerWidth >= 1024) {
          if (!root.classList.contains('lg-search-expanded')) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            root.classList.add('lg-search-expanded');
            closeFilterPopover();
            document.querySelector('.search-overlay')?.classList.remove('active');
            const inp = searchTrigger.querySelector('#main-search-input');
            if (inp) setTimeout(() => inp.focus(), 140);
          } else {
            // Keep click inside expanded input from triggering full-screen blur overlay
            e.stopPropagation();
            document.querySelector('.search-overlay')?.classList.remove('active');
          }
          return;
        }
        if (
          root.classList.contains('lg-search-expanded') &&
          !e.target?.closest?.('.search-btn-open') &&
          !e.target?.closest?.('.search-modal')
        ) {
          collapseExpandedSearch();
        }
        if (
          root.classList.contains('lg-filter-open') &&
          !e.target?.closest?.('#sano-shop-filters') &&
          !e.target?.closest?.('#sano-filter-chip')
        ) {
          closeFilterPopover();
        }
      },
      true
    );
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.documentElement.classList.contains('lg-search-expanded')) {
          collapseExpandedSearch();
        }
        if (document.documentElement.classList.contains('lg-filter-open')) {
          closeFilterPopover();
        }
      }
    });

    // Subtle Apple Liquid Glass cursor specular sheen on desktop hover (respects reduced motion)
    const canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (canHover && !reducedMotion) {
      let sheenRaf = 0;
      document.addEventListener(
        'pointermove',
        (e) => {
          const surface = e.target?.closest?.('.product-card, .cat-tile, .small-card, .article-card');
          if (!surface) return;
          if (sheenRaf) cancelAnimationFrame(sheenRaf);
          sheenRaf = requestAnimationFrame(() => {
            const rect = surface.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            surface.style.setProperty('--mx', `${x.toFixed(1)}%`);
            surface.style.setProperty('--my', `${y.toFixed(1)}%`);
          });
        },
        { passive: true }
      );
    }
  });
})();
