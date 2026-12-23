// Login page with SMS OTP bypass + password login + signup
(function () {
  const { apiFetch, showToast } = window.SanoRuntime || {};
  const form = document.getElementById('login-form');
  const errorMessage = document.getElementById('error-message');

  function getNextUrl() {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) return next;
    return './index.html';
  }

  // 1) Original SMS phone login (bypassed via mock dev_code)
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = document.getElementById('phone')?.value.trim();
    if (!phone) return;
    errorMessage.textContent = '';

    try {
      const response = await apiFetch('/api/account/signin/', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        sessionStorage.setItem('verify_token', data.verify_token || '');
        sessionStorage.setItem('phone', phone);
        if (data.dev_code) {
          sessionStorage.setItem('dev_code', String(data.dev_code));
        }
        window.location.href = `./confirm-code.html?next=${encodeURIComponent(getNextUrl())}`;
      } else {
        errorMessage.textContent = data.message || data.detail || 'خطایی رخ داده است';
      }
    } catch {
      errorMessage.textContent = 'اتصال به سرور برقرار نشد.';
    }
  });

  // 2) Add sleek password login & demo quick-login buttons below the original form
  document.addEventListener('DOMContentLoaded', () => {
    const card = form?.parentElement;
    if (!card || document.getElementById('sano-alt-auth')) return;

    const alt = document.createElement('div');
    alt.id = 'sano-alt-auth';
    alt.className = 'mt-6 pt-5 border-t border-gray-200 dark:border-gray-700 space-y-3 text-sm';
    alt.innerHTML = `
      <p class="text-xs text-center text-gray-500 dark:text-gray-400">
        ارسال پیامک در حالت تست شبیه‌سازی شده است — پس از ارسال شماره، کد تایید به‌صورت خودکار نمایش و پر می‌شود.
      </p>
      <div class="grid grid-cols-2 gap-2">
        <button type="button" id="demo-seller-login" class="py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-xs font-DanaMedium transition-all">
          ورود سریع فروشنده/ادمین
        </button>
        <button type="button" id="demo-buyer-login" class="py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-xs font-DanaMedium transition-all">
          ورود سریع خریدار
        </button>
      </div>
      <details class="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
        <summary class="cursor-pointer text-xs font-DanaMedium text-blue-600 dark:text-blue-400">ورود با شماره و رمز عبور</summary>
        <form id="pass-login-form" class="mt-3 space-y-2.5">
          <input id="pass-phone" type="text" placeholder="شماره موبایل" required class="w-full p-2.5 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-white text-sm" />
          <input id="pass-password" type="password" placeholder="رمز عبور" required class="w-full p-2.5 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-white text-sm" />
          <p id="pass-error" class="text-xs text-red-500"></p>
          <button type="submit" class="w-full py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm transition">ورود با رمز عبور</button>
        </form>
      </details>
      <details class="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
        <summary class="cursor-pointer text-xs font-DanaMedium text-blue-600 dark:text-blue-400">ثبت‌نام حساب جدید</summary>
        <form id="signup-form" class="mt-3 space-y-2.5">
          <div class="grid grid-cols-2 gap-2">
            <input id="su-first" type="text" placeholder="نام" required class="w-full p-2 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-white text-sm" />
            <input id="su-last" type="text" placeholder="نام خانوادگی" required class="w-full p-2 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-white text-sm" />
          </div>
          <input id="su-phone" type="text" placeholder="شماره موبایل (مثلاً 09123456789)" required class="w-full p-2 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-white text-sm" />
          <input id="su-email" type="email" placeholder="ایمیل (اختیاری)" class="w-full p-2 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-white text-sm" />
          <input id="su-pass" type="password" placeholder="رمز عبور" required class="w-full p-2 rounded-md border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-white text-sm" />
          <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <input id="su-seller" type="checkbox" /> ثبت‌نام به‌عنوان فروشنده
          </label>
          <p id="su-error" class="text-xs text-red-500"></p>
          <button type="submit" class="w-full py-2 rounded-md bg-green-600 hover:bg-green-700 text-white text-sm transition">ایجاد حساب</button>
        </form>
      </details>
    `;
    form.insertAdjacentElement('afterend', alt);

    async function doPasswordLogin(phone, password, errEl) {
      try {
        const res = await apiFetch('/api/token/', {
          method: 'POST',
          body: JSON.stringify({ phone, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          showToast('ورود با موفقیت انجام شد.', 'ok');
          window.location.href = getNextUrl();
        } else if (errEl) {
          errEl.textContent = data.detail || 'اطلاعات ورود نادرست است.';
        }
      } catch {
        if (errEl) errEl.textContent = 'خطا در اتصال به سرور.';
      }
    }

    document.getElementById('demo-seller-login')?.addEventListener('click', () => {
      doPasswordLogin('09120000001', 'seller1234', errorMessage);
    });
    document.getElementById('demo-buyer-login')?.addEventListener('click', () => {
      doPasswordLogin('09120000002', 'buyer1234', errorMessage);
    });
    document.getElementById('pass-login-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      doPasswordLogin(
        document.getElementById('pass-phone').value.trim(),
        document.getElementById('pass-password').value,
        document.getElementById('pass-error'),
      );
    });
    document.getElementById('signup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('su-error');
      errEl.textContent = '';
      const payload = {
        first_name: document.getElementById('su-first').value.trim(),
        last_name: document.getElementById('su-last').value.trim(),
        phone: document.getElementById('su-phone').value.trim(),
        email: document.getElementById('su-email').value.trim() || undefined,
        password: document.getElementById('su-pass').value,
        is_seller: document.getElementById('su-seller').checked,
      };
      const res = await apiFetch('/api/account/signup/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await doPasswordLogin(payload.phone, payload.password, errEl);
      } else {
        errEl.textContent = typeof data === 'object' ? JSON.stringify(data) : 'خطا در ثبت‌نام';
      }
    });
  });
})();