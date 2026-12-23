// OTP confirmation page with automatic SMS bypass (reads dev_code from mock API response)
(function () {
  const { apiFetch, showToast } = window.SanoRuntime || {};
  const otpForm = document.getElementById('otp-form');
  const inputs = Array.from(document.querySelectorAll('.otp-input'));
  const msgEl = document.getElementById('confirm-message');

  function getNextUrl() {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) return next;
    return './index.html';
  }

  const devCode = sessionStorage.getItem('dev_code') || '';
  const phone = sessionStorage.getItem('phone') || '';

  if (msgEl) {
    msgEl.textContent = devCode
      ? `پیامک شبیه‌سازی شد (${phone}) — کد تایید خودکار: ${devCode}`
      : `کد تایید برای شماره ${phone} ارسال شد.`;
  }

  if (devCode && devCode.length === 4 && inputs.length === 4) {
    devCode.split('').forEach((ch, idx) => {
      inputs[idx].value = ch;
    });
  }

  inputs.forEach((input, index) => {
    input.addEventListener('input', () => {
      if (input.value.length === 1 && index < inputs.length - 1) {
        inputs[index + 1].focus();
      }
    });
  });

  otpForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = inputs.map((i) => i.value).join('');
    const verify_token = sessionStorage.getItem('verify_token');
    if (!verify_token || code.length !== 4) {
      showToast('کد ۴ رقمی معتبر وارد کنید.', 'err');
      return;
    }

    try {
      const res = await apiFetch('/api/account/verify_code/', {
        method: 'POST',
        body: JSON.stringify({ code, verify_token }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        sessionStorage.removeItem('dev_code');
        sessionStorage.removeItem('verify_token');
        showToast('ورود با موفقیت انجام شد.', 'ok');
        window.location.href = getNextUrl();
      } else {
        showToast(data.message || 'کد تایید نادرست است.', 'err');
      }
    } catch {
      showToast('در ارتباط با سرور مشکلی پیش آمده است.', 'err');
    }
  });

  document.querySelector('.resend-code')?.addEventListener('click', async () => {
    if (!phone) return;
    const res = await apiFetch('/api/account/signin/', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.verify_token) {
      sessionStorage.setItem('verify_token', data.verify_token);
      if (data.dev_code) {
        sessionStorage.setItem('dev_code', String(data.dev_code));
        String(data.dev_code)
          .split('')
          .forEach((ch, idx) => {
            if (inputs[idx]) inputs[idx].value = ch;
          });
        if (msgEl) msgEl.textContent = `کد جدید شبیه‌سازی شد: ${data.dev_code}`;
      }
      showToast('کد تایید جدید ارسال شد.', 'ok');
    }
  });
})();