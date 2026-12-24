// Login & Signup page with Apple Liquid Glass segmented tabs, SMS OTP, password login, and role cards
(function () {
  const { apiFetch, showToast } = window.SanoRuntime || {};

  const form = document.getElementById('login-form');
  const passForm = document.getElementById('pass-login-form');
  const signupForm = document.getElementById('signup-form');
  const errorMessage = document.getElementById('error-message');
  const passError = document.getElementById('pass-error');
  const suError = document.getElementById('su-error');

  const headingEl = document.getElementById('auth-heading');
  const subtitleEl = document.getElementById('auth-subtitle');
  const demoSection = document.getElementById('auth-demo-section');
  const switchPrompt = document.getElementById('auth-switch-prompt');
  const indicator = document.getElementById('auth-tab-indicator');
  const tabs = [...document.querySelectorAll('[data-auth-tab]')];
  const panels = [...document.querySelectorAll('[data-auth-panel]')];
  const sellerCheckbox = document.getElementById('su-seller');
  const nationalWrap = document.getElementById('su-national-wrap');
  const nationalInput = document.getElementById('su-national-code');
  const roleCards = [...document.querySelectorAll('[data-role]')];
  const themeToggle = document.getElementById('auth-theme-toggle');

  const TAB_META = {
    sms: {
      index: 0,
      title: 'ورود به حساب کاربری',
      subtitle: 'با شماره موبایل خود سریع وارد شوید',
      showDemo: true,
      promptHtml: 'حساب کاربری ندارید؟ <button type="button" id="auth-switch-btn" class="auth-link-btn">ثبت‌نام کنید</button>',
      targetSwitch: 'signup',
    },
    password: {
      index: 1,
      title: 'ورود با رمز عبور',
      subtitle: 'شماره موبایل و رمز عبور خود را وارد کنید',
      showDemo: true,
      promptHtml: 'حساب کاربری ندارید؟ <button type="button" id="auth-switch-btn" class="auth-link-btn">ثبت‌نام کنید</button>',
      targetSwitch: 'signup',
    },
    signup: {
      index: 2,
      title: 'ساخت حساب کاربری جدید',
      subtitle: 'مشخصات خود را وارد کنید تا عضو سانو مارکت شوید',
      showDemo: false,
      promptHtml: 'قبلاً ثبت‌نام کرده‌اید؟ <button type="button" id="auth-switch-btn" class="auth-link-btn">وارد شوید</button>',
      targetSwitch: 'sms',
    },
  };

  let activeTab = 'sms';

  function getNextUrl() {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) return next;
    return './index.html';
  }

  function clearErrors() {
    if (errorMessage) errorMessage.textContent = '';
    if (passError) passError.textContent = '';
    if (suError) suError.textContent = '';
  }

  function setActiveTab(name, updateHash = false) {
    if (!TAB_META[name]) name = 'sms';
    activeTab = name;
    const meta = TAB_META[name];
    clearErrors();

    tabs.forEach((btn) => {
      const active = btn.dataset.authTab === name;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    panels.forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.authPanel === name);
    });

    // RTL track: index 0 is rightmost, so move left by -index * 100%
    if (indicator) {
      indicator.style.transform = `translate3d(${-meta.index * 100}%, 0, 0)`;
    }

    if (headingEl) headingEl.textContent = meta.title;
    if (subtitleEl) subtitleEl.textContent = meta.subtitle;
    if (demoSection) demoSection.hidden = !meta.showDemo;

    if (switchPrompt) {
      switchPrompt.innerHTML = meta.promptHtml;
      switchPrompt.querySelector('#auth-switch-btn')?.addEventListener('click', () => {
        setActiveTab(meta.targetSwitch, true);
      });
    }

    if (updateHash) {
      const newHash = name === 'sms' ? '' : `#${name}`;
      if (window.location.hash !== newHash) {
        history.replaceState(null, '', `${window.location.pathname}${window.location.search}${newHash}`);
      }
    }
  }

  function formatApiError(data, fallback) {
    if (!data) return fallback;
    if (typeof data === 'string') return data;
    if (data.detail) return String(data.detail);
    if (data.message) return String(data.message);
    if (typeof data === 'object') {
      const fieldLabels = {
        first_name: 'نام',
        last_name: 'نام خانوادگی',
        phone: 'شماره موبایل',
        email: 'ایمیل',
        password: 'رمز عبور',
        national_code: 'کد ملی',
      };
      const translateMsg = (m) => {
        const s = String(m);
        if (s.includes('already exists')) return 'قبلاً ثبت شده است';
        if (s.includes('must be numeric')) return 'باید فقط عدد و حداکثر ۱۱ رقم باشد';
        if (s.includes('National code is required')) return 'برای فروشنده الزامی است';
        if (s.includes('passwords must match')) return 'رمز عبور معتبر نیست';
        if (s.includes('required')) return 'الزامی است';
        return s;
      };
      const parts = [];
      for (const [k, v] of Object.entries(data)) {
        const msg = (Array.isArray(v) ? v.map(translateMsg) : [translateMsg(v)]).join('، ');
        parts.push(fieldLabels[k] ? `${fieldLabels[k]}: ${msg}` : msg);
      }
      if (parts.length) return parts.join(' | ');
    }
    return fallback;
  }

  function setBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.origText) btn.dataset.origText = btn.textContent || '';
      btn.textContent = busyText;
      btn.disabled = true;
    } else {
      if (btn.dataset.origText) btn.textContent = btn.dataset.origText;
      btn.disabled = false;
    }
  }

  // Theme toggle
  themeToggle?.addEventListener('click', () => {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  });

  // Tab bindings
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.authTab, true));
  });

  // Password visibility toggles
  document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.togglePass);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.classList.toggle('is-shown', !showing);
      btn.setAttribute('aria-label', showing ? 'نمایش رمز عبور' : 'مخفی کردن رمز عبور');
    });
  });

  // Buyer / Seller role cards synced to hidden #su-seller checkbox
  roleCards.forEach((card) => {
    card.addEventListener('click', () => {
      const isSeller = card.dataset.role === 'seller';
      if (sellerCheckbox) sellerCheckbox.checked = isSeller;
      if (nationalWrap) nationalWrap.hidden = !isSeller;
      if (nationalInput) nationalInput.required = isSeller;
      roleCards.forEach((c) => {
        const active = c === card;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-checked', String(active));
      });
    });
  });

  async function doPasswordLogin(phone, password, errEl, submitBtn) {
    setBusy(submitBtn, true, 'در حال ورود...');
    try {
      const res = await apiFetch('/api/token/', {
        method: 'POST',
        body: JSON.stringify({ phone, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.('ورود با موفقیت انجام شد.', 'ok');
        window.location.href = getNextUrl();
        return;
      }
      if (errEl) errEl.textContent = formatApiError(data, 'اطلاعات ورود نادرست است.');
    } catch {
      if (errEl) errEl.textContent = 'اتصال به سرور برقرار نشد.';
    } finally {
      setBusy(submitBtn, false);
    }
  }

  // 1) SMS OTP Login
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = document.getElementById('phone')?.value.trim();
    if (!phone) {
      if (errorMessage) errorMessage.textContent = 'لطفاً شماره موبایل خود را وارد کنید.';
      return;
    }
    errorMessage.textContent = '';
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'در حال ارسال کد...');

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
        return;
      }
      errorMessage.textContent = formatApiError(data, 'خطایی رخ داده است.');
    } catch {
      errorMessage.textContent = 'اتصال به سرور برقرار نشد.';
    } finally {
      setBusy(btn, false);
    }
  });

  // 2) Password Login
  passForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const phone = document.getElementById('pass-phone')?.value.trim();
    const password = document.getElementById('pass-password')?.value || '';
    if (!phone || !password) {
      if (passError) passError.textContent = 'شماره موبایل و رمز عبور را وارد کنید.';
      return;
    }
    if (passError) passError.textContent = '';
    doPasswordLogin(phone, password, passError, passForm.querySelector('button[type="submit"]'));
  });

  // 3) Signup
  signupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (suError) suError.textContent = '';

    const isSeller = !!sellerCheckbox?.checked;
    const password = document.getElementById('su-pass')?.value || '';
    const national_code = nationalInput?.value.trim() || '';
    const payload = {
      first_name: document.getElementById('su-first')?.value.trim() || '',
      last_name: document.getElementById('su-last')?.value.trim() || '',
      phone: document.getElementById('su-phone')?.value.trim() || '',
      email: document.getElementById('su-email')?.value.trim() || undefined,
      password,
      password2: password,
      is_seller: isSeller,
      national_code: isSeller ? national_code : undefined,
    };

    if (!payload.first_name || !payload.last_name || !payload.phone || !payload.password) {
      if (suError) suError.textContent = 'لطفاً نام، نام خانوادگی، شماره موبایل و رمز عبور را کامل وارد کنید.';
      return;
    }
    if (isSeller && !national_code) {
      if (suError) suError.textContent = 'برای ثبت‌نام به‌عنوان فروشنده، وارد کردن کد ملی الزامی است.';
      return;
    }

    const btn = signupForm.querySelector('button[type="submit"]');
    setBusy(btn, true, 'در حال ایجاد حساب...');

    try {
      const res = await apiFetch('/api/account/signup/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.('حساب کاربری شما با موفقیت ساخته شد.', 'ok');
        await doPasswordLogin(payload.phone, payload.password, suError, btn);
        return;
      }
      if (suError) suError.textContent = formatApiError(data, 'خطا در ثبت‌نام. دوباره تلاش کنید.');
    } catch {
      if (suError) suError.textContent = 'اتصال به سرور برقرار نشد.';
    } finally {
      setBusy(btn, false);
    }
  });

  // Quick demo buttons
  document.getElementById('demo-seller-login')?.addEventListener('click', (e) => {
    const errEl = activeTab === 'password' ? passError : errorMessage;
    doPasswordLogin('09120000001', 'seller1234', errEl, e.currentTarget);
  });
  document.getElementById('demo-buyer-login')?.addEventListener('click', (e) => {
    const errEl = activeTab === 'password' ? passError : errorMessage;
    doPasswordLogin('09120000002', 'buyer1234', errEl, e.currentTarget);
  });

  // Respect URL query (?tab=signup) or hash (#signup / #password)
  const params = new URLSearchParams(window.location.search);
  const initialTab = params.get('tab') || window.location.hash.replace('#', '') || 'sms';
  setActiveTab(initialTab, false);
})();