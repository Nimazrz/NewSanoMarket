// Catalog / Shop page wired to GET /api/market/products/ & /api/market/categories/
(function () {
  const { esc, safeImg, formatNum, apiFetch } = window.SanoRuntime;

  const state = {
    page: 1,
    ordering: '',
    search: new URLSearchParams(window.location.search).get('search') || '',
    category: new URLSearchParams(window.location.search).get('category') || '',
    minPrice: new URLSearchParams(window.location.search).get('price__gt') || '',
    maxPrice: new URLSearchParams(window.location.search).get('price__lt') || '',
  };

  function mapOrdering(val) {
    if (!val) return '';
    if (val === 'price' || val === 'ordering_price') return 'ordering_price';
    if (val === '-price' || val === '-ordering_price') return '-ordering_price';
    if (val === '-sales_count' || val === '-sold_count') return '-sold_count';
    if (val === '-rating' || val === '-average_rating') return '-average_rating';
    return val;
  }

  async function loadProducts() {
    const container = document.getElementById('product-list');
    if (!container) return;

    const params = new URLSearchParams();
    params.set('page', String(state.page));
    if (state.ordering) params.set('ordering', state.ordering);
    if (state.category) params.set('category', state.category);
    if (state.search) params.set('search', state.search);
    if (state.minPrice) params.set('price__gt', state.minPrice);
    if (state.maxPrice) params.set('price__lt', state.maxPrice);

    try {
      const res = await apiFetch(`/api/market/products/?${params.toString()}`);
      const data = await res.json();

      const totalCountEl = document.getElementById('product-count');
      if (totalCountEl) {
        totalCountEl.textContent = `${new Intl.NumberFormat('fa-IR').format(data.count || 0)} کالا`;
      }

      const items = data.results || [];
      if (items.length === 0) {
        container.innerHTML = `<div class="col-span-full text-center py-12 text-gray-500">محصولی با این فیلتر یافت نشد.</div>`;
        renderPagination(0);
        return;
      }

      container.innerHTML = items
        .map((product) => {
          const img1 = safeImg(product.images?.[0]?.image_url);
          const img2 = safeImg(product.images?.[1]?.image_url || img1);
          const finalPrice = product.offer_price ?? product.price;
          const hasDiscount = !!product.offer;
          const rating = product.average_rating ?? '5.0';

          return `
            <div class="product-card group">
              <div class="product-card_header">
                <div class="flex items-center gap-x-2">
                  <div class="tooltip">
                    <button type="button" class="add-to-cart-btn rounded-full p-1.5 app-border app-hover" data-product-id="${esc(product.id)}" aria-label="افزودن به سبد خرید">
                      <svg class="size-4"><use href="#shopping-cart"></use></svg>
                    </button>
                    <div class="tooltiptext">سبد خرید</div>
                  </div>
                  <div class="tooltip">
                    <a href="product-details.html?id=${encodeURIComponent(product.id)}" class="block rounded-full p-1.5 app-border app-hover" aria-label="مشاهده جزئیات">
                      <svg class="size-4"><use href="#eye"></use></svg>
                    </a>
                    <div class="tooltiptext">جزئیات</div>
                  </div>
                </div>
                ${hasDiscount ? `<span class="product-card_badge">${esc(product.offer)}% تخفیف</span>` : ''}
              </div>

              <a href="product-details.html?id=${encodeURIComponent(product.id)}" class="sano-card-media">
                <img class="sano-img-primary" loading="lazy" decoding="async" src="${esc(img1)}" alt="${esc(product.name)}">
                <img class="sano-img-secondary opacity-0" loading="lazy" decoding="async" src="${esc(img2)}" alt="${esc(product.name)}">
              </a>

              <div class="space-y-2 mt-3">
                <a href="product-details.html?id=${encodeURIComponent(product.id)}" class="product-card_link">${esc(product.name)}</a>
                <div class="product-card_price-wrapper">
                  <div class="product-card_rate">
                    <span class="flex items-center gap-x-0.5">
                      <svg class="size-4 text-blue-500 mb-0.5"><use href="#rocket"></use></svg>
                      <p class="text-xs">ارسال امروز</p>
                    </span>
                    <span class="text-gray-400 flex items-center text-sm gap-x-0.5">
                      <p>${esc(rating)}</p>
                      <svg class="size-4 mb-1"><use href="#star"></use></svg>
                    </span>
                  </div>
                  <div class="product-card_price">
                    ${product.offer_price ? `<del>${formatNum(product.price)} <h6>تومان</h6></del>` : ''}
                    <p>${formatNum(finalPrice)}</p>
                    <span>تومان</span>
                  </div>
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      renderPagination(data.count || 0);
    } catch {
      container.innerHTML = `<p class="text-red-500 col-span-full py-8 text-center">خطا در بارگذاری محصولات</p>`;
    }
  }

  function renderPagination(totalItems) {
    const pagination = document.getElementById('pagination');
    if (!pagination) return;
    const pageSize = 8;
    const totalPages = Math.ceil(totalItems / pageSize);
    if (totalPages <= 1) {
      pagination.innerHTML = '';
      return;
    }

    let html = '<ul class="flex items-center gap-x-3 child:flex child:items-center child:justify-center child:w-8 child:h-8 child:cursor-pointer child:shadow child:rounded-lg child:transition-all child:duration-300">';
    if (state.page > 1) {
      html += `<li class="bg-white dark:bg-gray-800 hover:bg-blue-500 hover:text-white"><a href="#" data-page="${state.page - 1}"><svg class="size-5 rotate-180"><use href="#chevron-left"></use></svg></a></li>`;
    }
    for (let i = 1; i <= totalPages; i++) {
      html += `<li class="${i === state.page ? 'text-white bg-blue-500' : 'bg-white dark:bg-gray-800 hover:bg-blue-500 hover:text-white'}"><a href="#" data-page="${i}">${i}</a></li>`;
    }
    if (state.page < totalPages) {
      html += `<li class="bg-white dark:bg-gray-800 hover:bg-blue-500 hover:text-white"><a href="#" data-page="${state.page + 1}"><svg class="size-5"><use href="#chevron-left"></use></svg></a></li>`;
    }
    html += '</ul>';
    pagination.innerHTML = html;

    pagination.querySelectorAll('a[data-page]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        state.page = parseInt(link.dataset.page, 10) || 1;
        loadProducts();
      });
    });
  }

  function injectInlineFilters() {
    const productList = document.getElementById('product-list');
    if (!productList || document.getElementById('sano-inline-filter-bar')) return;

    const bar = document.createElement('div');
    bar.id = 'sano-inline-filter-bar';
    bar.className = 'mb-4 bg-white dark:bg-gray-800 rounded-lg shadow p-3 flex flex-wrap items-center gap-2';
    bar.innerHTML = `
      <select id="sano-cat-filter" class="px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/10 bg-transparent">
        <option value="">همه دسته‌بندی‌ها</option>
      </select>
      <input id="sano-min-price" type="number" min="0" step="100000" value="${esc(state.minPrice)}" placeholder="حداقل قیمت (تومان)" class="w-40 px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/10 bg-transparent" />
      <input id="sano-max-price" type="number" min="0" step="100000" value="${esc(state.maxPrice)}" placeholder="حداکثر قیمت (تومان)" class="w-40 px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/10 bg-transparent" />
      <input id="sano-search-filter" type="search" value="${esc(state.search)}" placeholder="جستجوی محصول…" class="flex-1 min-w-[160px] px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/10 bg-transparent" />
      <button id="sano-apply-filters" type="button" class="px-4 py-2 text-sm rounded-lg bg-blue-500 text-white hover:bg-blue-600 transition-all">اعمال</button>
      <button id="sano-reset-filters" type="button" class="px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-gray-700 transition-all">پاک کردن</button>
    `;
    productList.parentElement.insertBefore(bar, productList);

    // Load categories
    apiFetch('/api/market/categories/')
      .then((r) => r.json())
      .then((cats) => {
        const sel = document.getElementById('sano-cat-filter');
        if (!sel || !Array.isArray(cats)) return;
        cats.forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c.key;
          opt.textContent = c.label;
          if (c.key === state.category) opt.selected = true;
          sel.appendChild(opt);
        });
      })
      .catch(() => {});

    document.getElementById('sano-apply-filters')?.addEventListener('click', () => {
      state.category = document.getElementById('sano-cat-filter').value;
      state.minPrice = document.getElementById('sano-min-price').value.trim();
      state.maxPrice = document.getElementById('sano-max-price').value.trim();
      state.search = document.getElementById('sano-search-filter').value.trim();
      state.page = 1;
      loadProducts();
    });

    document.getElementById('sano-reset-filters')?.addEventListener('click', () => {
      state.category = '';
      state.minPrice = '';
      state.maxPrice = '';
      state.search = '';
      state.ordering = '';
      state.page = 1;
      document.getElementById('sano-cat-filter').value = '';
      document.getElementById('sano-min-price').value = '';
      document.getElementById('sano-max-price').value = '';
      document.getElementById('sano-search-filter').value = '';
      loadProducts();
    });
  }

  function setupSortHandlers() {
    document.querySelectorAll('#sort-options li, #mobile-sort-options li').forEach((option) => {
      option.addEventListener('click', () => {
        const ordering = mapOrdering(option.getAttribute('data-order') || '');
        document.querySelectorAll('#sort-options li, #mobile-sort-options li').forEach((o) => {
          o.classList.remove('text-blue-500');
          o.classList.add('text-gray-400');
        });
        option.classList.remove('text-gray-400');
        option.classList.add('text-blue-500');
        state.ordering = ordering;
        state.page = 1;
        loadProducts();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('product-list')) return;
    injectInlineFilters();
    setupSortHandlers();
    loadProducts();
  });
})();