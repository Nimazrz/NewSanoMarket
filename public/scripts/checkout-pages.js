// Powers shopping-cart.html, checkout.html, payment.html (card bypass), and successful-payment.html
(function () {
  const { esc, safeImg, formatNum, formatToman, showToast, apiFetch, getCurrentUser } = window.SanoRuntime;

  function pageName() {
    return window.location.pathname.split('/').pop() || 'index.html';
  }

  // 1) SHOPPING-CART.HTML
  async function initShoppingCartPage() {
    const main = document.querySelector('main.container');
    const section = main?.querySelector('section');
    if (!section) return;

    async function render() {
      const res = await apiFetch('/api/cart/cart/');
      if (!res.ok) return;
      const data = await res.json();
      const items = data.items || [];
      const total = Number(data.total_price || 0);

      if (!items.length) {
        section.innerHTML = `
          <div class="w-full text-center py-16 flex flex-col items-center gap-4">
            <img src="./images/svg/empty-cart.svg" class="w-48 opacity-80" alt="سبد خرید خالی">
            <h2 class="font-DanaDemiBold text-xl">سبد خرید شما خالی است</h2>
            <a href="./shop.html" class="px-6 py-2.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition">بازگشت به فروشگاه</a>
          </div>
        `;
        return;
      }

      const itemsHtml = items
        .map((item) => {
          const p = item.product || {};
          const pid = p.id || item.product_id;
          const name = p.name || `محصول #${pid}`;
          const img = safeImg(p.image_url || p.images?.[0]?.image_url);
          const qty = Number(item.quantity || 1);
          const lineTotal = Number(item.total ?? qty * Number(item.price || 0));
          return `
            <div class="w-full flex justify-between relative border-b border-gray-200 dark:border-white/10 pb-4">
              <div class="flex flex-col sm:flex-row items-center gap-6">
                <div class="flex w-fit flex-col gap-2">
                  <div class="w-32 h-28 bg-white rounded-lg p-2 flex-center border border-gray-100">
                    <img src="${esc(img)}" class="max-h-full max-w-full object-contain" alt="${esc(name)}">
                  </div>
                  <div class="flex items-center justify-between gap-x-2 rounded-lg border border-gray-200 dark:border-white/20 py-1 px-2">
                    <button type="button" class="sc-inc text-green-600" data-pid="${esc(pid)}"><svg class="w-4 h-4"><use href="#plus"></use></svg></button>
                    <span class="text-base font-DanaMedium">${qty}</span>
                    <button type="button" class="sc-dec text-red-500" data-pid="${esc(pid)}"><svg class="w-4 h-4"><use href="#minus"></use></svg></button>
                  </div>
                </div>
                <div class="flex flex-col gap-y-2">
                  <a href="./product-details.html?id=${encodeURIComponent(pid)}" class="font-DanaDemiBold hover:text-blue-500">${esc(name)}</a>
                  <p class="text-sm text-gray-500">قیمت واحد: ${formatToman(item.price)}</p>
                  <p class="text-lg font-DanaDemiBold text-blue-600 dark:text-blue-400">${formatToman(lineTotal)}</p>
                </div>
              </div>
              <button type="button" class="sc-rm text-red-500 hover:text-red-700 self-start p-1" data-pid="${esc(pid)}" aria-label="حذف">
                <svg class="w-5 h-5"><use href="#x-mark"></use></svg>
              </button>
            </div>
          `;
        })
        .join('');

      section.innerHTML = `
        <div class="w-full lg:w-3/4 flex flex-col gap-y-6">
          <div class="flex items-center justify-between border-b border-gray-200 dark:border-white/10 pb-3">
            <span class="flex items-center gap-x-2">
              <h2 class="font-DanaMedium text-xl">سبد خرید</h2>
              <p class="text-gray-400">(${items.length} کالا)</p>
            </span>
            <button type="button" id="sc-clear-all" class="flex items-center gap-x-1 text-red-600 cursor-pointer hover:underline">
              <span class="font-DanaMedium text-sm">حذف همه</span>
              <svg class="w-5 h-5"><use href="#trash"></use></svg>
            </button>
          </div>
          <div class="w-full flex flex-col gap-y-4">${itemsHtml}</div>
        </div>
        <div class="w-full lg:w-1/4 lg:sticky top-5 flex flex-col gap-y-4">
          <ul class="child:flex child:items-center child:justify-between space-y-5">
            <li>
              <p>تعداد اقلام</p>
              <p class="text-gray-600 dark:text-gray-300">${items.reduce((s, x) => s + Number(x.quantity || 1), 0)}</p>
            </li>
            <li class="border-t-2 border-dashed border-gray-300 pt-5 font-DanaDemiBold">
              <p>مبلغ نهایی:</p>
              <p class="text-blue-600 dark:text-blue-400">${formatToman(total)}</p>
            </li>
          </ul>
          <a href="./checkout.html" class="w-full mt-2 flex items-center gap-x-1 justify-center bg-blue-500 text-white hover:bg-blue-600 transition-all rounded-lg shadow py-2.5">
            تایید و تکمیل سفارش
            <svg class="w-5 h-5"><use href="#shopping-bag"></use></svg>
          </a>
        </div>
      `;

      section.querySelectorAll('.sc-inc').forEach((b) =>
        b.addEventListener('click', async () => {
          await apiFetch('/api/cart/cart/add/', { method: 'POST', body: JSON.stringify({ product_id: Number(b.dataset.pid) }) });
          await render();
          window.loadCart?.();
        }),
      );
      section.querySelectorAll('.sc-dec').forEach((b) =>
        b.addEventListener('click', async () => {
          await apiFetch('/api/cart/cart/decrease/', { method: 'POST', body: JSON.stringify({ product_id: Number(b.dataset.pid) }) });
          await render();
          window.loadCart?.();
        }),
      );
      section.querySelectorAll('.sc-rm').forEach((b) =>
        b.addEventListener('click', async () => {
          await apiFetch('/api/cart/cart/remove-item/', { method: 'POST', body: JSON.stringify({ product_id: Number(b.dataset.pid) }) });
          await render();
          window.loadCart?.();
        }),
      );
      document.getElementById('sc-clear-all')?.addEventListener('click', async () => {
        await apiFetch('/api/cart/cart/clear/', { method: 'POST' });
        await render();
        window.loadCart?.();
      });
    }

    render();
  }

  // 2) CHECKOUT.HTML
  async function initCheckoutPage() {
    const main = document.querySelector('main.container');
    const section = main?.querySelector('section');
    if (!section) return;

    const user = await getCurrentUser();
    if (!user) {
      window.location.href = `./login.html?next=${encodeURIComponent('/checkout.html')}`;
      return;
    }

    const [cartRes, addrRes] = await Promise.all([
      apiFetch('/api/cart/cart/'),
      apiFetch('/api/account/address/'),
    ]);
    const cartData = await cartRes.json().catch(() => ({ items: [], total_price: 0 }));
    const addrData = await addrRes.json().catch(() => ({ results: [] }));
    const items = cartData.items || [];
    const addresses = Array.isArray(addrData) ? addrData : addrData.results || [];
    const total = Number(cartData.total_price || 0);

    if (!items.length) {
      section.innerHTML = `
        <div class="w-full rounded-lg bg-white dark:bg-gray-800 shadow p-10 text-center">
          <p class="text-lg font-DanaMedium mb-4">سبد خرید شما خالی است.</p>
          <a href="./shop.html" class="px-5 py-2 bg-blue-500 text-white rounded-lg">رفتن به فروشگاه</a>
        </div>
      `;
      return;
    }

    const addrOptions = addresses
      .map(
        (a, idx) => `
          <label class="flex items-start gap-3 p-3 rounded-lg border border-gray-200 dark:border-white/10 cursor-pointer hover:border-blue-400">
            <input type="radio" name="saved_address" value="${esc(a.id)}" ${idx === 0 ? 'checked' : ''} class="mt-1">
            <div class="text-sm">
              <p class="font-DanaDemiBold">${esc(a.province)}، ${esc(a.city)}</p>
              <p class="text-gray-500">${esc(a.address)} — کدپستی: ${esc(a.postal_code)}</p>
            </div>
          </label>
        `,
      )
      .join('');

    section.innerHTML = `
      <div class="w-full lg:w-3/4 flex flex-col gap-y-4 child:rounded-lg child:bg-white child:dark:bg-gray-800 child:shadow child:p-5">
        <div class="space-y-4">
          <div class="flex items-center gap-x-2">
            <a href="./shopping-cart.html"><svg class="size-5"><use href="#arrow-right"></use></svg></a>
            <p class="font-DanaDemiBold text-lg">آدرس و اطلاعات گیرنده</p>
          </div>
          ${addresses.length ? `<div class="space-y-2"><p class="text-sm text-gray-500">آدرس‌های ذخیره شده:</p>${addrOptions}</div>` : ''}
          <form id="co-form" class="w-full grid grid-cols-12 gap-3 pt-2 border-t border-gray-100 dark:border-white/10">
            <input id="co-first" type="text" placeholder="نام*" value="${esc(user.first_name || '')}" required class="col-span-6 p-2.5 rounded-md bg-slate-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
            <input id="co-last" type="text" placeholder="نام خانوادگی*" value="${esc(user.last_name || '')}" required class="col-span-6 p-2.5 rounded-md bg-slate-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
            <input id="co-phone" type="text" placeholder="تلفن*" value="${esc(user.phone || '')}" required class="col-span-12 p-2.5 rounded-md bg-slate-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
            ${
              addresses.length
                ? `<p class="col-span-12 text-xs text-gray-500">یا برای ثبت آدرس جدید فیلدهای زیر را پر کنید:</p>`
                : ''
            }
            <input id="co-province" type="text" placeholder="استان${addresses.length ? '' : '*'}" ${addresses.length ? '' : 'required'} class="col-span-6 p-2.5 rounded-md bg-slate-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
            <input id="co-city" type="text" placeholder="شهر${addresses.length ? '' : '*'}" ${addresses.length ? '' : 'required'} class="col-span-6 p-2.5 rounded-md bg-slate-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
            <input id="co-postal" type="text" placeholder="کد پستی${addresses.length ? '' : '*'}" ${addresses.length ? '' : 'required'} class="col-span-6 p-2.5 rounded-md bg-slate-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
            <input id="co-address" type="text" placeholder="نشانی کامل${addresses.length ? '' : '*'}" ${addresses.length ? '' : 'required'} class="col-span-6 p-2.5 rounded-md bg-slate-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
          </form>
        </div>
        <div>
          <h3 class="font-DanaDemiBold mb-3">خلاصه اقلام (${items.length})</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            ${items
              .map((item) => {
                const p = item.product || {};
                const img = safeImg(p.image_url || p.images?.[0]?.image_url);
                return `
                  <div class="flex items-center gap-3 p-2 rounded-lg border border-gray-200 dark:border-white/10">
                    <img src="${esc(img)}" class="w-16 h-16 object-contain bg-white rounded p-1" alt="${esc(p.name)}">
                    <div class="text-sm">
                      <p class="font-DanaMedium line-clamp-1">${esc(p.name)}</p>
                      <p class="text-gray-500">${esc(item.quantity)} عدد · ${formatToman(item.total)}</p>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
      <div class="w-full lg:w-1/4 lg:sticky top-5 flex flex-col gap-y-4 rounded-lg bg-white dark:bg-gray-800 shadow p-4">
        <ul class="child:flex child:items-center child:justify-between space-y-5">
          <li><p>مبلغ کالاها</p><p>${formatToman(total)}</p></li>
          <li class="border-t-2 border-dashed border-gray-300 pt-5 font-DanaDemiBold">
            <p>مبلغ نهایی:</p><p class="text-blue-600 dark:text-blue-400">${formatToman(total)}</p>
          </li>
        </ul>
        <button type="button" id="co-submit-btn" class="w-full mt-2 flex items-center gap-x-1 justify-center bg-blue-500 text-white hover:bg-blue-600 transition-all rounded-lg shadow py-2.5">
          ادامه به پرداخت (شبیه‌سازی‌شده)
        </button>
      </div>
    `;

    document.getElementById('co-submit-btn')?.addEventListener('click', async () => {
      const first_name = document.getElementById('co-first').value.trim();
      const last_name = document.getElementById('co-last').value.trim();
      const phone = document.getElementById('co-phone').value.trim();
      const province = document.getElementById('co-province').value.trim();
      const city = document.getElementById('co-city').value.trim();
      const postal_code = document.getElementById('co-postal').value.trim();
      const addressText = document.getElementById('co-address').value.trim();

      let addressId = document.querySelector('input[name="saved_address"]:checked')?.value || null;

      if (province && city && postal_code && addressText) {
        const aRes = await apiFetch('/api/account/address/', {
          method: 'POST',
          body: JSON.stringify({ province, city, postal_code, address: addressText }),
        });
        const aData = await aRes.json().catch(() => ({}));
        if (!aRes.ok) {
          showToast(aData.detail || 'خطا در ثبت آدرس جدید', 'err');
          return;
        }
        addressId = aData.id;
      }

      if (!addressId) {
        showToast('لطفاً یک آدرس انتخاب یا ثبت کنید.', 'err');
        return;
      }

      const oRes = await apiFetch('/api/cart/cart/create-order/', {
        method: 'POST',
        body: JSON.stringify({
          first_name,
          last_name,
          phone,
          address_id: Number(addressId),
        }),
      });
      const oData = await oRes.json().catch(() => ({}));
      if (oRes.ok && (oData.order_id || oData.id)) {
        const oid = oData.order_id || oData.id;
        window.location.href = `./payment.html?order=${encodeURIComponent(oid)}`;
      } else {
        showToast(oData.detail || oData.error || 'خطا در ایجاد سفارش', 'err');
      }
    });
  }

  // 3) PAYMENT.HTML (simulated card payment bypass)
  async function initPaymentPage() {
    const main = document.querySelector('main.container');
    const section = main?.querySelector('section');
    if (!section) return;

    const orderId = new URLSearchParams(window.location.search).get('order');
    if (!orderId) {
      window.location.href = './dashboard-orders.html';
      return;
    }

    const res = await apiFetch(`/api/orders/orders/${encodeURIComponent(orderId)}/`);
    if (res.status === 401) {
      window.location.href = `./login.html?next=${encodeURIComponent(`/payment.html?order=${orderId}`)}`;
      return;
    }
    if (!res.ok) {
      section.innerHTML = `<div class="w-full bg-white dark:bg-gray-800 rounded-lg shadow p-8 text-center">سفارش یافت نشد.</div>`;
      return;
    }
    const order = await res.json();

    section.innerHTML = `
      <div class="w-full lg:w-3/4 flex flex-col gap-y-4 child:rounded-lg child:bg-white child:dark:bg-gray-800 child:shadow child:p-5">
        <div class="space-y-4">
          <div class="flex items-center gap-x-2">
            <a href="./dashboard-orders.html"><svg class="size-5"><use href="#arrow-right"></use></svg></a>
            <p class="font-DanaDemiBold text-lg">پرداخت سفارش #${esc(order.id)}</p>
          </div>
          <div class="rounded-lg bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 p-4 text-sm text-blue-800 dark:text-blue-200">
            حالت تست فعال است: نیازی به وارد کردن اطلاعات کارت بانکی نیست. با کلیک روی دکمه پرداخت نهایی، تراکنش به‌صورت خودکار تایید می‌شود.
          </div>
          <div class="rounded-lg border border-blue-500 p-4 flex items-center gap-3">
            <svg class="size-6 text-blue-500"><use href="#card"></use></svg>
            <div>
              <p class="font-DanaDemiBold">درگاه شبیه‌سازی‌شده سانومارکت (بدون کارت)</p>
              <p class="text-xs text-gray-500">تایید آنی پرداخت و به‌روزرسانی موجودی انبار</p>
            </div>
          </div>
          <div class="text-sm text-gray-600 dark:text-gray-300 space-y-1">
            <p>گیرنده: <strong>${esc(order.first_name)} ${esc(order.last_name)}</strong> (${esc(order.phone)})</p>
            <p>تعداد اقلام: <strong>${(order.items || []).length}</strong></p>
          </div>
        </div>
      </div>
      <div class="w-full lg:w-1/4 lg:sticky top-5 flex flex-col gap-y-4 rounded-lg bg-white dark:bg-gray-800 shadow p-4">
        <ul class="child:flex child:items-center child:justify-between space-y-5">
          <li><p>شماره سفارش</p><p>#${esc(order.id)}</p></li>
          <li class="border-t-2 border-dashed border-gray-300 pt-5 font-DanaDemiBold">
            <p>مبلغ نهایی:</p><p class="text-blue-600 dark:text-blue-400">${formatToman(order.total_price)}</p>
          </li>
        </ul>
        <button type="button" id="pay-bypass-btn" class="w-full mt-2 flex items-center gap-x-1 justify-center bg-green-600 text-white hover:bg-green-700 transition-all rounded-lg shadow py-2.5">
          پرداخت نهایی (شبیه‌سازی‌شده)
        </button>
      </div>
    `;

    document.getElementById('pay-bypass-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'در حال تایید پرداخت...';
      try {
        const reqRes = await apiFetch('/api/orders/payment/request/', {
          method: 'POST',
          body: JSON.stringify({ order_id: Number(order.id) }),
        });
        const reqData = await reqRes.json().catch(() => ({}));
        const rawVerifyUrl = reqData.startpay_url || reqData.payment_url;
        if (!reqRes.ok || !rawVerifyUrl) {
          throw new Error(reqData.error || reqData.detail || 'خطا در شروع پرداخت');
        }
        const verifyUrl = rawVerifyUrl.startsWith('http')
          ? new URL(rawVerifyUrl).pathname + new URL(rawVerifyUrl).search
          : rawVerifyUrl;
        const verRes = await apiFetch(verifyUrl, { method: 'GET' });
        const verData = await verRes.json().catch(() => ({}));
        if (!verRes.ok) {
          throw new Error(verData.error || verData.detail || 'تایید پرداخت ناموفق بود');
        }
        window.location.href = `./successful-payment.html?order=${encodeURIComponent(order.id)}&ref=${encodeURIComponent(verData.RefID || verData.ref_id || reqData.authority || 'SIM-' + order.id)}`;
      } catch (err) {
        showToast(err.message || 'خطا در پرداخت شبیه‌سازی‌شده', 'err');
        btn.disabled = false;
        btn.textContent = 'پرداخت نهایی (شبیه‌سازی‌شده)';
      }
    });
  }

  // 4) SUCCESSFUL-PAYMENT.HTML
  function initSuccessPage() {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('order') || '-';
    const refId = params.get('ref') || 'SIM-OK';
    const ul = document.querySelector('main section ul');
    if (ul) {
      ul.innerHTML = `
        <li><span>درگاه پرداختی :</span><span class="text-gray-400">درگاه شبیه‌سازی‌شده (بدون کارت)</span></li>
        <li><span>شماره سفارش :</span><span class="text-gray-400">#${esc(orderId)}</span></li>
        <li><span>تاریخ تراکنش :</span><span class="text-gray-400">${new Date().toLocaleDateString('fa-IR')}</span></li>
        <li><span>شماره پیگیری :</span><span class="text-gray-400">${esc(refId)}</span></li>
        <li><span>وضعیت :</span><span class="text-green-500">پرداخت موفق</span></li>
      `;
    }
    const trackLink = Array.from(document.querySelectorAll('main section a')).find((a) =>
      a.textContent.includes('پیگیری'),
    );
    if (trackLink) trackLink.href = './dashboard-orders.html';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const name = pageName();
    if (name === 'shopping-cart.html') initShoppingCartPage();
    else if (name === 'checkout.html') initCheckoutPage();
    else if (name === 'payment.html') initPaymentPage();
    else if (name === 'successful-payment.html') initSuccessPage();
  });
})();
