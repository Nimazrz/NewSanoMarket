(function () {
  const { esc, safeImg, formatNum, apiFetch } = window.SanoRuntime;

  function setupDesktopSearch() {
    const searchBtnOpen = document.querySelector('.search-btn-open');
    const searchModal = document.querySelector('.search-modal');
    const searchInput = document.querySelector('#search-input') || document.querySelector('#main-search-input');
    const resultList = document.querySelector('#search-result-list') || document.querySelector('.search-modal ul');
    const resultQuery = document.querySelector('#search-result-query') || document.querySelector('.search-modal .text-blue-400');

    if (!searchBtnOpen || !searchModal || !searchInput || !resultList) return;

    searchBtnOpen.addEventListener('click', (e) => {
      e.stopPropagation();
      searchModal.classList.toggle('active');
      searchInput.focus();
    });

    document.addEventListener('click', (e) => {
      if (!searchModal.contains(e.target) && !searchBtnOpen.contains(e.target)) {
        searchModal.classList.remove('active');
      }
    });

    let debounceTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const query = searchInput.value.trim();
      if (!query) {
        resultList.innerHTML = '';
        if (resultQuery) resultQuery.textContent = '';
        return;
      }
      if (resultQuery) resultQuery.textContent = query;
      debounceTimer = setTimeout(async () => {
        try {
          const res = await apiFetch(`/api/market/products/?search=${encodeURIComponent(query)}`);
          if (!res.ok) throw new Error('search failed');
          const data = await res.json();
          const results = data.results || [];
          if (!results.length) {
            resultList.innerHTML = `<li class="text-gray-400 text-sm">نتیجه‌ای پیدا نشد</li>`;
            return;
          }
          resultList.innerHTML = results
            .map((item) => {
              const img = safeImg(item.images?.[0]?.image_url);
              const price = item.offer_price ?? item.price;
              return `
                <li>
                  <a href="./product-details.html?id=${encodeURIComponent(item.id)}" class="flex items-center justify-between w-full hover:text-blue-500 transition-colors">
                    <div class="flex items-center gap-x-2">
                      <img src="${esc(img)}" class="w-10 h-10 rounded-md object-contain bg-white p-0.5" alt="${esc(item.name)}">
                      <span>${esc(item.name)}</span>
                    </div>
                    <span class="text-sm ${item.offer_price ? 'text-green-500' : 'text-gray-400'}">${formatNum(price)} تومان</span>
                  </a>
                </li>
              `;
            })
            .join('');
        } catch {
          resultList.innerHTML = `<li class="text-red-500 text-sm">خطا در دریافت نتایج</li>`;
        }
      }, 300);
    });
  }

  document.addEventListener('DOMContentLoaded', setupDesktopSearch);
})();