// Session cart drawer backed by /api/cart/cart/*
(function () {
  const { esc, safeImg, formatNum, showToast, apiFetch } = window.SanoRuntime || {};

  function updateCartBadge(count) {
    const badges = document.querySelectorAll('#cart-badge-count');
    badges.forEach((badge) => {
      badge.textContent = String(count);
      if (badge.parentElement) {
        badge.parentElement.style.display = count > 0 ? 'flex' : 'none';
      }
    });
  }

  async function addToCart(productId, quantity = 1) {
    const id = parseInt(productId, 10);
    if (!id) return false;
    try {
      const res = await apiFetch('/api/cart/cart/add/', {
        method: 'POST',
        body: JSON.stringify({ product_id: id, quantity }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast('محصول به سبد خرید اضافه شد.', 'ok');
        await loadCart();
        return true;
      }
      showToast(data.message || data.detail || 'خطا در افزودن به سبد خرید', 'err');
      return false;
    } catch {
      showToast('ارتباط با سرور برقرار نشد.', 'err');
      return false;
    }
  }

  async function decreaseCartItem(productId) {
    const id = parseInt(productId, 10);
    if (!id) return;
    try {
      const res = await apiFetch('/api/cart/cart/decrease/', {
        method: 'POST',
        body: JSON.stringify({ product_id: id }),
      });
      if (res.ok) await loadCart();
    } catch {
      showToast('خطا در تغییر تعداد محصول', 'err');
    }
  }

  async function clearCartItems() {
    try {
      const res = await apiFetch('/api/cart/cart/clear/', { method: 'POST' });
      if (res.ok) {
        showToast('سبد خرید خالی شد.', 'ok');
        await loadCart();
      }
    } catch {
      showToast('خطا در خالی کردن سبد خرید', 'err');
    }
  }

  async function loadCart() {
    const container = document.getElementById('cart-items-container');
    try {
      const res = await apiFetch('/api/cart/cart/', { method: 'GET' });
      if (!res.ok) return null;
      const data = await res.json();
      const items = data.items || [];
      const totalPrice = Number(data.total_price || 0);
      const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 1), 0);

      updateCartBadge(totalQty);
      if (!container) return data;

      if (items.length === 0) {
        container.innerHTML = `
          <div class="text-center py-10 text-gray-500 dark:text-gray-300">
            <svg class="mx-auto mb-4 size-12 text-blue-500 opacity-60">
              <use href="#shopping-bag" />
            </svg>
            <p class="text-lg font-DanaMedium">سبد خرید شما خالی است</p>
            <a href="./shop.html" class="inline-block mt-4 text-sm text-blue-500 hover:underline">مشاهده فروشگاه</a>
          </div>
        `;
        return data;
      }

      let html = `
        <div class="flex items-center justify-between pb-2 border-b-2 border-gray-200 dark:border-gray-600 text-gray-800 dark:text-gray-300">
          <h2 class="font-DanaMedium text-lg">
            سبد خرید <span class="text-sm text-gray-400 font-Dana">(${items.length} مورد)</span>
          </h2>
          <div class="flex items-center gap-x-2">
            <button id="clear-cart-btn" type="button" class="text-red-500 text-sm hover:underline font-Dana">خالی کردن</button>
            <svg class="size-5 cursor-pointer close-cart mb-.5"><use href="#x-mark" /></svg>
          </div>
        </div>
        <div class="flex flex-col divide-y-2 divide-gray-200 dark:divide-gray-600 my-4 pb-24">
      `;

      items.forEach((item) => {
        const product = item.product || {};
        const productId = product.id || item.product_id;
        if (!productId) return;
        const productName = product.name || 'نامشخص';
        const imageUrl = safeImg(product.image_url || product.images?.[0]?.image_url);
        const quantity = Number(item.quantity || 1);
        const total = Number(item.total ?? quantity * Number(item.price || 0));

        html += `
          <div class="grid grid-cols-12 gap-x-2 w-full py-4">
            <div class="col-span-4 w-24 h-20 bg-white rounded-lg p-1 flex-center">
              <a href="product-details.html?id=${encodeURIComponent(productId)}">
                <img src="${esc(imageUrl)}" class="rounded-lg w-full h-full object-contain" alt="${esc(productName)}">
              </a>
            </div>
            <div class="col-span-8 flex flex-col justify-between">
              <a href="product-details.html?id=${encodeURIComponent(productId)}">
                <h2 class="font-DanaMedium line-clamp-2 text-sm">${esc(productName)}</h2>
              </a>
              <div class="flex items-center justify-between gap-x-2 mt-2">
                <div class="w-20 flex items-center justify-between gap-x-1 rounded-lg border border-gray-200 dark:border-white/20 py-1 px-2">
                  <button type="button" class="increment text-green-600" data-product-id="${esc(productId)}" aria-label="افزایش">
                    <svg class="size-4"><use href="#plus"></use></svg>
                  </button>
                  <span class="text-sm font-DanaMedium">${quantity}</span>
                  <button type="button" class="decrement text-red-500" data-product-id="${esc(productId)}" aria-label="کاهش">
                    <svg class="size-4"><use href="#minus"></use></svg>
                  </button>
                </div>
                <p class="text-sm text-blue-500 dark:text-blue-400 font-DanaMedium">
                  ${formatNum(total)} <span class="font-Dana text-xs">تومان</span>
                </p>
              </div>
            </div>
          </div>
        `;
      });

      html += `
        </div>
        <div class="w-full sticky bottom-0 bg-white dark:bg-gray-800 flex items-center justify-between border-t-2 border-gray-200 dark:border-gray-600 pt-4 pb-2">
          <div>
            <p class="text-gray-500 dark:text-gray-300 text-xs">مبلغ قابل پرداخت :</p>
            <p class="text-base text-blue-500 dark:text-blue-400 font-DanaDemiBold">
              ${formatNum(totalPrice)} <span class="font-Dana text-xs">تومان</span>
            </p>
          </div>
          <a href="./shopping-cart.html" class="py-2 px-4 bg-blue-600 flex-center hover:bg-blue-700 transition-all rounded-lg text-white text-sm">
            مشاهده سبد و ثبت سفارش
          </a>
        </div>
      `;

      container.innerHTML = html;
      return data;
    } catch {
      return null;
    }
  }

  // Global event delegation so dynamically rendered cards/buttons always work
  document.addEventListener('click', async (e) => {
    const addBtn = e.target.closest?.('.add-to-cart-btn');
    if (addBtn) {
      e.preventDefault();
      e.stopPropagation();
      const pid = addBtn.dataset.productId || addBtn.getAttribute('data-product-id');
      if (pid) await addToCart(pid, 1);
      return;
    }
    const cartInc = e.target.closest?.('#cart-items-container .increment');
    if (cartInc) {
      e.preventDefault();
      e.stopPropagation();
      await addToCart(cartInc.dataset.productId, 1);
      return;
    }
    const cartDec = e.target.closest?.('#cart-items-container .decrement');
    if (cartDec) {
      e.preventDefault();
      e.stopPropagation();
      await decreaseCartItem(cartDec.dataset.productId);
      return;
    }
    if (e.target.closest?.('#clear-cart-btn')) {
      e.preventDefault();
      await clearCartItems();
      return;
    }
    if (e.target.closest?.('#cart-items-container .close-cart')) {
      document.querySelector('.cart')?.classList.remove('active');
      document.querySelector('.overlay')?.classList.remove('active');
    }
  });

  window.loadCart = loadCart;
  window.addToCart = addToCart;
  window.updateCartBadge = updateCartBadge;
  window.setupQuantityButtons = () => {};
  window.setupAddToCartButtons = () => {};

  document.addEventListener('DOMContentLoaded', () => {
    loadCart();
  });
})();