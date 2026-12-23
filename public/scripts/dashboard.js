// Dashboard pages: profile, addresses CRUD, orders CRUD + simulated payment, seller products CRUD, admin link
(function () {
  const { esc, safeImg, formatNum, formatToman, showToast, apiFetch, getCurrentUser, ORDER_STATUS_FA } = window.SanoRuntime;

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await getCurrentUser();
    if (!user) {
      window.location.href = `./login.html?next=${encodeURIComponent(window.location.pathname)}`;
      return;
    }

    const userNameEl = document.getElementById('user-name');
    const userPhoneEl = document.getElementById('user-phone');
    const userNameMobileEl = document.getElementById('user-name-mobile');
    const userPhoneMobileEl = document.getElementById('user-phone-mobile');
    const tableBody = document.getElementById('orders-table-body');
    const paginationEl = document.getElementById('pagination');
    let userData = user;
    let editingAddressId = null;

    document.querySelector('.open-user-menu')?.addEventListener('click', () => {
      document.querySelector('.user-menu')?.classList.toggle('hidden');
    });
    document.querySelector('.close-user-menu')?.addEventListener('click', () => {
      document.querySelector('.user-menu')?.classList.add('hidden');
    });

    // Profile
    try {
      const pRes = await apiFetch('/api/account/profile/');
      if (pRes.ok) {
        userData = await pRes.json();
      }
    } catch {
      // fallback to auth/user
    }

    const fullName = `${userData.first_name || ''} ${userData.last_name || ''}`.trim() || 'کاربر';
    if (userNameEl) userNameEl.textContent = fullName;
    if (userPhoneEl) userPhoneEl.textContent = userData.phone || '';
    if (userNameMobileEl) userNameMobileEl.textContent = fullName;
    if (userPhoneMobileEl) userPhoneMobileEl.textContent = userData.phone || '';

    // Addresses
    const addressListEl = document.getElementById('user-address-list');
    async function loadUserAddresses() {
      if (!addressListEl) return;
      try {
        const res = await apiFetch('/api/account/address/');
        const data = await res.json();
        const addresses = Array.isArray(data) ? data : data.results || [];
        if (!addresses.length) {
          addressListEl.innerHTML = `<li class="text-sm text-gray-400">هیچ آدرسی ثبت نشده است.</li>`;
          return;
        }
        addressListEl.innerHTML = addresses
          .map(
            (address) => `
              <li class="relative w-full border border-blue-300 dark:border-blue-400 p-4 rounded-lg" data-address-id="${esc(address.id)}">
                <span class="flex items-center gap-x-1 text-blue-500 dark:text-blue-400">
                  <svg class="size-6"><use href="#map"></use></svg>
                  <h2 class="font-DanaMedium">${esc(address.province)} - ${esc(address.city)}</h2>
                </span>
                <div class="space-y-1.5 text-gray-600 dark:text-gray-300 mt-3 mr-2 text-sm">
                  <p>${esc(address.address)}</p>
                  <p>کد پستی: ${esc(address.postal_code)}</p>
                  <p>گیرنده: ${esc(fullName)}</p>
                </div>
                <span class="absolute left-4 bottom-3 flex items-center gap-x-4">
                  <button type="button" class="edit-address text-blue-500 hover:opacity-80" data-address-id="${esc(address.id)}" aria-label="ویرایش">
                    <svg class="size-5"><use href="#edit"></use></svg>
                  </button>
                  <button type="button" class="delete-address text-red-500 hover:opacity-80" data-address-id="${esc(address.id)}" aria-label="حذف">
                    <svg class="size-5"><use href="#trash"></use></svg>
                  </button>
                </span>
              </li>
            `,
          )
          .join('');

        addressListEl.querySelectorAll('.edit-address').forEach((btn) => {
          btn.addEventListener('click', () => {
            const addr = addresses.find((a) => String(a.id) === String(btn.dataset.addressId));
            if (!addr) return;
            editingAddressId = addr.id;
            document.getElementById('address-province').value = addr.province || '';
            document.getElementById('address-city').value = addr.city || '';
            document.getElementById('address-postal').value = addr.postal_code || '';
            document.getElementById('address-detail').value = addr.address || '';
            const submitBtn = document.getElementById('submit-new-address');
            if (submitBtn) submitBtn.textContent = 'ویرایش آدرس';
            document.getElementById('new-address-form-container')?.classList.remove('hidden');
          });
        });

        addressListEl.querySelectorAll('.delete-address').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const r = await apiFetch(`/api/account/address/${encodeURIComponent(btn.dataset.addressId)}/`, {
              method: 'DELETE',
            });
            if (r.ok || r.status === 204) {
              showToast('آدرس حذف شد.', 'ok');
              loadUserAddresses();
            }
          });
        });
      } catch {
        addressListEl.innerHTML = `<li class="text-sm text-red-500">خطا در بارگذاری آدرس‌ها</li>`;
      }
    }

    const addNewAddressBtn = document.getElementById('add-new-address');
    const formContainer = document.getElementById('new-address-form-container');
    const submitAddressBtn = document.getElementById('submit-new-address');
    const cancelAddressBtn = document.getElementById('cancel-address');

    function clearAddressForm() {
      ['address-province', 'address-city', 'address-postal', 'address-detail'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
    }

    addNewAddressBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      editingAddressId = null;
      if (submitAddressBtn) submitAddressBtn.textContent = 'ثبت آدرس';
      clearAddressForm();
      formContainer?.classList.remove('hidden');
    });

    cancelAddressBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      editingAddressId = null;
      clearAddressForm();
      formContainer?.classList.add('hidden');
    });

    submitAddressBtn?.addEventListener('click', async (e) => {
      e.preventDefault();
      const payload = {
        province: document.getElementById('address-province')?.value.trim(),
        city: document.getElementById('address-city')?.value.trim(),
        postal_code: document.getElementById('address-postal')?.value.trim(),
        address: document.getElementById('address-detail')?.value.trim(),
      };
      if (!payload.province || !payload.city || !payload.postal_code || !payload.address) {
        showToast('لطفاً همه فیلدهای آدرس را پر کنید.', 'err');
        return;
      }
      const url = editingAddressId
        ? `/api/account/address/${encodeURIComponent(editingAddressId)}/`
        : '/api/account/address/';
      const method = editingAddressId ? 'PUT' : 'POST';
      const r = await apiFetch(url, { method, body: JSON.stringify(payload) });
      if (r.ok) {
        showToast(editingAddressId ? 'آدرس ویرایش شد.' : 'آدرس جدید ثبت شد.', 'ok');
        editingAddressId = null;
        clearAddressForm();
        formContainer?.classList.add('hidden');
        loadUserAddresses();
      } else {
        showToast('خطا در ذخیره آدرس', 'err');
      }
    });

    loadUserAddresses();

    // Orders
    async function loadOrders(url = '/api/orders/orders/') {
      if (!tableBody) return;
      try {
        const safeUrl = url.startsWith('http')
          ? new URL(url).pathname + new URL(url).search
          : url;
        const res = await apiFetch(safeUrl);
        if (!res.ok) throw new Error('failed');
        const ordersResponse = await res.json();
        const ordersArray = Array.isArray(ordersResponse) ? ordersResponse : ordersResponse.results || [];
        const ordersCountEl = document.getElementById('orders-count');
        if (ordersCountEl) ordersCountEl.textContent = `${ordersResponse.count ?? ordersArray.length} سفارش`;

        if (!ordersArray.length) {
          tableBody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-gray-500">شما هنوز سفارشی ثبت نکرده‌اید.</td></tr>`;
          if (paginationEl) paginationEl.innerHTML = '';
          return;
        }

        tableBody.innerHTML = '';
        for (const order of ordersArray) {
          const date = order.created ? new Date(order.created).toLocaleDateString('fa-IR') : '-';
          const status = ORDER_STATUS_FA[order.status] || order.status;
          const totalFmt = formatToman(order.total_price);

          const row = document.createElement('tr');
          row.className = 'bg-white border-b dark:bg-gray-800 dark:border-gray-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700';
          row.innerHTML = `
            <td class="px-4 py-3 font-DanaMedium whitespace-nowrap">${esc(order.first_name)} ${esc(order.last_name)} (#${esc(order.id)})</td>
            <td class="px-4 py-3 whitespace-nowrap">${esc(date)}</td>
            <td class="px-4 py-3 whitespace-nowrap font-DanaMedium">${esc(totalFmt)}</td>
            <td class="px-4 py-3 whitespace-nowrap">${esc(status)}</td>
            <td class="px-4 py-3 whitespace-nowrap">
              ${
                order.status === 'awaiting_payment'
                  ? `<a href="./payment.html?order=${encodeURIComponent(order.id)}" class="px-3 py-1 rounded bg-green-600 text-white text-xs hover:bg-green-700">پرداخت</a>`
                  : `<span class="text-xs text-gray-400">جزئیات</span>`
              }
            </td>
          `;

          let detailRow = null;
          row.addEventListener('click', async (e) => {
            if (e.target.closest('a')) return;
            if (detailRow) {
              detailRow.remove();
              detailRow = null;
              return;
            }
            const dRes = await apiFetch(`/api/orders/orders/${encodeURIComponent(order.id)}/`);
            if (!dRes.ok) return;
            const fullOrder = await dRes.json();
            const items = fullOrder.items || [];
            const itemsHtml = items
              .map(
                (item) => `
                  <div class="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-white/10 text-sm">
                    <a href="./product-details.html?id=${encodeURIComponent(item.product)}" class="font-DanaDemiBold hover:text-blue-500">محصول #${esc(item.product)}</a>
                    <p class="text-gray-500 mt-1">تعداد: ${esc(item.quantity)} · ${formatToman(item.price)}</p>
                  </div>
                `,
              )
              .join('');

            const addrText =
              fullOrder.address && typeof fullOrder.address === 'object'
                ? `${fullOrder.address.province || ''}، ${fullOrder.address.city || ''}، ${fullOrder.address.address || ''} (${fullOrder.address.postal_code || ''})`
                : `آدرس #${fullOrder.address || '-'}`;

            detailRow = document.createElement('tr');
            detailRow.innerHTML = `
              <td colspan="5" class="bg-gray-50 dark:bg-gray-900 px-6 py-4 space-y-3">
                <div class="font-DanaDemiBold">جزئیات سفارش #${esc(fullOrder.id)}</div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">${itemsHtml}</div>
                <div class="text-sm text-gray-600 dark:text-gray-300 space-y-1">
                  <p>گیرنده: ${esc(fullOrder.first_name)} ${esc(fullOrder.last_name)} · ${esc(fullOrder.phone)}</p>
                  <p>آدرس: ${esc(addrText)}</p>
                  <p class="font-DanaDemiBold text-green-600">مبلغ کل: ${formatToman(fullOrder.total_price)}</p>
                </div>
                <div class="flex flex-wrap gap-2">
                  ${
                    fullOrder.status === 'awaiting_payment'
                      ? `<a href="./payment.html?order=${encodeURIComponent(fullOrder.id)}" class="px-4 py-1.5 rounded bg-green-600 text-white text-xs">تایید پرداخت (شبیه‌سازی)</a>
                         <button type="button" class="delete-order-btn px-4 py-1.5 rounded bg-red-600 text-white text-xs" data-oid="${esc(fullOrder.id)}">حذف سفارش</button>`
                      : ''
                  }
                </div>
              </td>
            `;
            detailRow.querySelector('.delete-order-btn')?.addEventListener('click', async () => {
              const delRes = await apiFetch(`/api/orders/orders/${encodeURIComponent(fullOrder.id)}/`, { method: 'DELETE' });
              if (delRes.ok || delRes.status === 204) {
                showToast('سفارش حذف شد.', 'ok');
                loadOrders();
              }
            });
            row.insertAdjacentElement('afterend', detailRow);
          });

          tableBody.appendChild(row);
        }

        if (paginationEl) {
          paginationEl.innerHTML = '';
          if (ordersResponse.previous) {
            const p = document.createElement('button');
            p.className = 'mx-2 text-xs text-blue-600';
            p.textContent = '« قبلی';
            p.onclick = () => loadOrders(ordersResponse.previous);
            paginationEl.appendChild(p);
          }
          if (ordersResponse.next) {
            const n = document.createElement('button');
            n.className = 'mx-2 text-xs text-blue-600';
            n.textContent = 'بعدی »';
            n.onclick = () => loadOrders(ordersResponse.next);
            paginationEl.appendChild(n);
          }
        }
      } catch {
        tableBody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-red-500">خطا در بارگذاری سفارش‌ها</td></tr>`;
      }
    }

    loadOrders();

    // Seller product CRUD panel inside dashboard.html when user is seller
    if ((userData.is_seller || user.is_seller) && tableBody && !document.getElementById('sano-seller-products-card')) {
      const container = tableBody.closest('.bg-white')?.parentElement || document.querySelector('main section');
      if (container) {
        const card = document.createElement('div');
        card.id = 'sano-seller-products-card';
        card.className = 'bg-white dark:bg-gray-800 rounded-lg shadow p-5 mt-6 space-y-4';
        card.innerHTML = `
          <div class="flex items-center justify-between">
            <h3 class="font-DanaDemiBold text-lg">مدیریت محصولات فروشنده</h3>
          </div>
          <form id="sp-create-form" class="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <input id="sp-name" type="text" placeholder="نام محصول" required class="p-2 rounded border border-gray-200 dark:border-white/10 dark:bg-gray-900" />
            <input id="sp-price" type="number" placeholder="قیمت (تومان)" required min="0" class="p-2 rounded border border-gray-200 dark:border-white/10 dark:bg-gray-900" />
            <input id="sp-inv" type="number" placeholder="موجودی" value="10" min="0" class="p-2 rounded border border-gray-200 dark:border-white/10 dark:bg-gray-900" />
            <button type="submit" class="md:col-span-3 py-2 rounded bg-blue-600 text-white hover:bg-blue-700">ثبت محصول جدید</button>
          </form>
          <div id="sp-list" class="overflow-x-auto text-sm"></div>
        `;
        container.appendChild(card);

        async function loadSellerProducts() {
          const listEl = document.getElementById('sp-list');
          const res = await apiFetch('/api/market/products/');
          const data = await res.json();
          const items = data.results || [];
          listEl.innerHTML = `
            <table class="w-full text-right">
              <thead><tr class="border-b border-gray-200 dark:border-white/10 text-xs text-gray-500"><th class="p-2">محصول</th><th class="p-2">قیمت (تومان)</th><th class="p-2">موجودی</th><th class="p-2">عملیات</th></tr></thead>
              <tbody>
                ${items
                  .map(
                    (p) => `
                      <tr class="border-b border-gray-100 dark:border-white/5">
                        <td class="p-2">${esc(p.name)}</td>
                        <td class="p-2"><input type="number" data-sp-price="${esc(p.id)}" value="${esc(p.price)}" class="w-28 p-1 rounded border border-gray-200 dark:bg-gray-900" /></td>
                        <td class="p-2"><input type="number" data-sp-inv="${esc(p.id)}" value="${esc(p.inventory)}" class="w-16 p-1 rounded border border-gray-200 dark:bg-gray-900" /></td>
                        <td class="p-2 flex gap-2">
                          <button type="button" data-sp-save="${esc(p.id)}" class="px-2 py-1 text-xs rounded bg-blue-500 text-white">ذخیره</button>
                          <button type="button" data-sp-del="${esc(p.id)}" class="px-2 py-1 text-xs rounded bg-red-500 text-white">حذف</button>
                        </td>
                      </tr>
                    `,
                  )
                  .join('')}
              </tbody>
            </table>
          `;
          listEl.querySelectorAll('[data-sp-save]').forEach((btn) =>
            btn.addEventListener('click', async () => {
              const id = btn.dataset.spSave;
              const price = Number(listEl.querySelector(`[data-sp-price="${id}"]`).value);
              const inventory = Number(listEl.querySelector(`[data-sp-inv="${id}"]`).value);
              const r = await apiFetch(`/api/market/products/${encodeURIComponent(id)}/`, {
                method: 'PATCH',
                body: JSON.stringify({ price, inventory }),
              });
              showToast(r.ok ? 'محصول به‌روزرسانی شد.' : 'خطا در ویرایش محصول', r.ok ? 'ok' : 'err');
            }),
          );
          listEl.querySelectorAll('[data-sp-del]').forEach((btn) =>
            btn.addEventListener('click', async () => {
              const r = await apiFetch(`/api/market/products/${encodeURIComponent(btn.dataset.spDel)}/`, { method: 'DELETE' });
              if (r.ok || r.status === 204) {
                showToast('محصول حذف شد.', 'ok');
                loadSellerProducts();
              }
            }),
          );
        }

        document.getElementById('sp-create-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const r = await apiFetch('/api/market/products/', {
            method: 'POST',
            body: JSON.stringify({
              name: document.getElementById('sp-name').value.trim(),
              category: 'electronics',
              price: Number(document.getElementById('sp-price').value),
              inventory: Number(document.getElementById('sp-inv').value),
            }),
          });
          if (r.ok) {
            showToast('محصول جدید ثبت شد.', 'ok');
            e.target.reset();
            loadSellerProducts();
          } else {
            showToast('خطا در ثبت محصول', 'err');
          }
        });

        loadSellerProducts();
      }
    }
  });
})();