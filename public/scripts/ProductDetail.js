// Product Detail page wired to GET /api/market/products/:id/, related_products, rate_product, comments CRUD, and cart/add
(function () {
  const { esc, safeImg, formatNum, showToast, apiFetch, getCurrentUser } = window.SanoRuntime;

  document.addEventListener('DOMContentLoaded', async () => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) return;

    let product;
    try {
      const res = await apiFetch(`/api/market/products/${encodeURIComponent(id)}/`);
      if (!res.ok) throw new Error('not found');
      product = await res.json();
    } catch {
      showToast('محصول مورد نظر پیدا نشد.', 'err');
      return;
    }

    const currentUser = await getCurrentUser();
    const titleEl = document.getElementById('product-title');
    const descriptionEl = document.getElementById('product-description');
    const priceEl = document.getElementById('price');
    const finalPriceContainer = document.getElementById('final-price');
    const mainImageContainer = document.getElementById('main-image');
    const thumbnailContainer = document.getElementById('image-thumbnails');
    const sliderWrapper = document.querySelector('.slider-modal .swiper-wrapper');
    const mobileSliderWrapper = document.getElementById('mobile-slider-wrapper');
    const featuresContainer = document.getElementById('product-features');
    const commentsContainer = document.getElementById('product-comments');
    const sliderModalTitle = document.getElementById('slider-modal-title');
    const expandBtn = document.getElementById('expand-description-btn');
    const fadeOverlay = document.getElementById('description-fade');
    const specTitleList = document.getElementById('spec-titles');
    const specValueList = document.getElementById('spec-values');
    const relatedWrapper = document.getElementById('related-products-wrapper');

    if (titleEl) titleEl.textContent = product.name ?? '';
    if (sliderModalTitle) sliderModalTitle.textContent = product.name ?? '';
    if (descriptionEl) descriptionEl.textContent = product.description ?? 'توضیحی ثبت نشده است.';

    const unitPrice = Number(product.offer_price ?? product.price ?? 0);
    if (priceEl) {
      priceEl.innerHTML = product.offer_price
        ? `<del class="text-red-400">${formatNum(product.price)} تومان</del> → ${formatNum(unitPrice)} تومان`
        : `${formatNum(unitPrice)} تومان`;
    }
    if (finalPriceContainer) {
      finalPriceContainer.innerHTML = product.offer_price
        ? `<div class="flex flex-wrap items-center gap-x-2"><del class="text-gray-400 text-base">${formatNum(product.price)}</del><p class="text-2xl font-DanaDemiBold">${formatNum(unitPrice)}</p><span class="text-base">تومان</span></div>`
        : `<div class="flex items-center gap-x-2"><p class="text-2xl font-DanaDemiBold">${formatNum(unitPrice)}</p><span class="text-base">تومان</span></div>`;
    }

    // Wire quantity + / - , subtotal, and Add to Cart in the right-hand sticky price card
    const qtyInput = document.getElementById('customInput');
    const priceCard = finalPriceContainer?.parentElement;
    if (priceCard) {
      const subtotalEl = Array.from(priceCard.querySelectorAll('button p')).find((p) =>
        p.textContent.includes('تومان'),
      );
      const addBtn = Array.from(priceCard.querySelectorAll('button')).find((b) =>
        b.textContent.includes('افزودن به سبد'),
      );
      const incBtn = priceCard.querySelector('.increment');
      const decBtn = priceCard.querySelector('.decrement');

      const updateSubtotal = () => {
        const qty = Math.max(1, Math.min(Number(product.inventory || 20), Number(qtyInput?.value || 1)));
        if (qtyInput) qtyInput.value = String(qty);
        if (subtotalEl) subtotalEl.textContent = `${formatNum(qty * unitPrice)} تومان`;
      };
      updateSubtotal();

      incBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        if (qtyInput) qtyInput.value = String(Number(qtyInput.value || 1) + 1);
        updateSubtotal();
      });
      decBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        if (qtyInput) qtyInput.value = String(Math.max(1, Number(qtyInput.value || 1) - 1));
        updateSubtotal();
      });
      qtyInput?.addEventListener('change', updateSubtotal);

      if (addBtn) {
        addBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          const qty = Math.max(1, Number(qtyInput?.value || 1));
          if (window.addToCart) await window.addToCart(product.id, qty);
        });

        // Add sleek rating bar + stock info under Add to Cart
        if (!document.getElementById('sano-pdp-rating-box')) {
          const ratingBox = document.createElement('div');
          ratingBox.id = 'sano-pdp-rating-box';
          ratingBox.className = 'border-t border-gray-200 dark:border-white/10 pt-4 space-y-2';
          ratingBox.innerHTML = `
            <p class="text-xs text-gray-500">امتیاز میانگین: <strong class="text-gray-800 dark:text-gray-100">${esc(product.average_rating ?? 'ثبت نشده')}</strong> · موجودی: <strong>${esc(product.inventory)}</strong></p>
            <div class="flex items-center gap-1" id="sano-rate-stars">
              <span class="text-xs text-gray-500 ml-1">امتیاز شما:</span>
              ${[1, 2, 3, 4, 5]
                .map(
                  (s) =>
                    `<button type="button" data-star="${s}" class="w-7 h-7 rounded-md border border-gray-300 dark:border-white/20 text-xs hover:bg-blue-500 hover:text-white transition-all">${s}</button>`,
                )
                .join('')}
            </div>
          `;
          addBtn.insertAdjacentElement('afterend', ratingBox);

          ratingBox.querySelectorAll('[data-star]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const stars = Number(btn.dataset.star);
              const res = await apiFetch('/api/market/rate_product/', {
                method: 'POST',
                body: JSON.stringify({ product: product.id, stars }),
              });
              if (res.status === 401) {
                showToast('برای ثبت امتیاز ابتدا وارد حساب شوید.', 'err');
                return;
              }
              if (res.ok) {
                showToast(`امتیاز ${stars} ستاره ثبت شد.`, 'ok');
              } else {
                showToast('خطا در ثبت امتیاز', 'err');
              }
            });
          });
        }
      }
    }

    // Images
    const images = Array.isArray(product.images) ? product.images : [];
    const mainImage = safeImg(images[0]?.image_url);
    if (mainImageContainer) {
      mainImageContainer.innerHTML = `<img src="${esc(mainImage)}" class="cursor-pointer object-contain bg-white rounded-lg max-h-[380px] mx-auto p-3" alt="${esc(product.name)}">`;
    }
    if (thumbnailContainer) {
      thumbnailContainer.innerHTML = images
        .slice(0, 4)
        .map(
          (img) => `
            <div class="p-1 cursor-pointer bg-white rounded-lg border border-gray-200 dark:border-white/10" data-thumb-src="${esc(safeImg(img.image_url))}">
              <img src="${esc(safeImg(img.image_url))}" class="object-contain rounded-lg h-16 w-full" alt="${esc(product.name)}" />
            </div>
          `,
        )
        .join('');
      thumbnailContainer.querySelectorAll('[data-thumb-src]').forEach((el) => {
        el.addEventListener('click', () => {
          const targetImg = mainImageContainer?.querySelector('img');
          if (targetImg) targetImg.src = el.dataset.thumbSrc;
        });
      });
    }
    const slidesHtml = images
      .map((img) => `<div class="swiper-slide flex-center bg-white"><img src="${esc(safeImg(img.image_url))}" class="object-contain max-h-[420px]" alt="${esc(product.name)}"></div>`)
      .join('');
    if (sliderWrapper) sliderWrapper.innerHTML = slidesHtml;
    if (mobileSliderWrapper) mobileSliderWrapper.innerHTML = slidesHtml;

    // Specs
    if (featuresContainer) {
      if (Array.isArray(product.info) && product.info.length) {
        featuresContainer.innerHTML = product.info
          .map(
            (item) => `
              <div class="col-span-12 md:col-span-6 xl:col-span-4">
                <p class="text-xs text-gray-500">${esc(item.title)}</p>
                <p class="line-clamp-1 font-DanaDemiBold text-sm text-slate-800 dark:text-slate-200">${esc(item.text)}</p>
              </div>
            `,
          )
          .join('');
      } else {
        featuresContainer.innerHTML = `<p class="text-gray-400 col-span-12">ویژگی‌ای برای این محصول ثبت نشده است.</p>`;
      }
    }
    if (specTitleList && specValueList) {
      if (Array.isArray(product.info) && product.info.length) {
        specTitleList.innerHTML = product.info.map((i) => `<li class="pt-2">${esc(i.title)}</li>`).join('');
        specValueList.innerHTML = product.info.map((i) => `<li class="pt-2">${esc(i.text)}</li>`).join('');
      } else {
        specTitleList.innerHTML = '<li>مشخصاتی ثبت نشده است</li>';
        specValueList.innerHTML = '';
      }
    }

    // Description expand toggle
    setTimeout(() => {
      if (descriptionEl && expandBtn && descriptionEl.scrollHeight > 110) {
        expandBtn.style.display = 'flex';
        fadeOverlay?.classList.remove('hidden');
      } else if (expandBtn) {
        expandBtn.classList.add('hidden');
      }
    }, 100);
    expandBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      descriptionEl.classList.toggle('line-clamp-4');
      fadeOverlay?.classList.toggle('hidden');
    });

    // Load & render real comments
    async function loadComments() {
      const target = commentsContainer || document.querySelector('.comments-container');
      if (!target) return;
      try {
        const res = await apiFetch(`/api/market/comments/?product=${encodeURIComponent(product.id)}`);
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.results || [];
        if (!list.length) {
          target.innerHTML = `<p class="text-gray-500 py-4">هنوز دیدگاهی ثبت نشده است.</p>`;
          return;
        }
        target.innerHTML = list
          .map((c) => {
            const canDelete = currentUser && Number(currentUser.id) === Number(c.user);
            return `
              <div class="border-b border-gray-200 dark:border-white/10 pb-4 mb-4 text-sm flex items-start justify-between gap-4">
                <div>
                  <h4 class="font-DanaDemiBold text-gray-800 dark:text-gray-100">${esc(c.title)}</h4>
                  <p class="text-gray-600 dark:text-gray-300 mt-1">${esc(c.text)}</p>
                </div>
                ${
                  canDelete
                    ? `<button type="button" data-delete-comment="${esc(c.id)}" class="text-xs text-red-500 hover:underline shrink-0">حذف</button>`
                    : ''
                }
              </div>
            `;
          })
          .join('');
        target.querySelectorAll('[data-delete-comment]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const r = await apiFetch(`/api/market/comments/${encodeURIComponent(btn.dataset.deleteComment)}/`, {
              method: 'DELETE',
            });
            if (r.ok || r.status === 204) {
              showToast('دیدگاه حذف شد.', 'ok');
              loadComments();
            }
          });
        });
      } catch {
        // ignore
      }
    }
    loadComments();

    // Submit comment form
    const submitCommentBtn = document.getElementById('submit-comment');
    const commentMsg = document.getElementById('comment-message');
    submitCommentBtn?.addEventListener('click', async () => {
      const title = document.getElementById('comment-title')?.value.trim();
      const text = document.getElementById('comment-text')?.value.trim();
      if (!title || !text) {
        if (commentMsg) commentMsg.textContent = 'لطفاً عنوان و متن دیدگاه را وارد کنید.';
        return;
      }
      const res = await apiFetch('/api/market/comments/', {
        method: 'POST',
        body: JSON.stringify({ product: product.id, title, text }),
      });
      if (res.status === 401) {
        if (commentMsg) commentMsg.textContent = 'برای ثبت دیدگاه ابتدا وارد حساب کاربری شوید.';
        showToast('ابتدا وارد حساب کاربری شوید.', 'err');
        return;
      }
      if (res.ok) {
        if (commentMsg) commentMsg.textContent = 'دیدگاه شما با موفقیت ثبت شد.';
        document.getElementById('comment-title').value = '';
        document.getElementById('comment-text').value = '';
        showToast('دیدگاه ثبت شد.', 'ok');
        loadComments();
      } else {
        if (commentMsg) commentMsg.textContent = 'خطا در ثبت دیدگاه.';
      }
    });

    // Related products carousel
    if (relatedWrapper) {
      try {
        const res = await apiFetch(`/api/market/related_products/${encodeURIComponent(product.id)}`);
        const data = await res.json();
        const items = data.results || data || [];
        if (Array.isArray(items) && items.length) {
          relatedWrapper.innerHTML = items
            .map((item) => {
              const img1 = safeImg(item.images?.[0]?.image_url);
              const img2 = safeImg(item.images?.[1]?.image_url || img1);
              const price = item.offer_price ?? item.price;
              return `
                <div class="swiper-slide product-card group">
                  <a href="product-details.html?id=${encodeURIComponent(item.id)}" class="sano-card-media">
                    <img class="sano-img-primary" src="${esc(img1)}" alt="${esc(item.name)}" />
                    <img class="sano-img-secondary opacity-0" src="${esc(img2)}" alt="${esc(item.name)}" />
                  </a>
                  <div class="space-y-2 mt-3">
                    <a href="product-details.html?id=${encodeURIComponent(item.id)}" class="product-card_link">${esc(item.name)}</a>
                    <div class="product-card_price-wrapper">
                      <div class="product-card_price">
                        ${item.offer_price ? `<del>${formatNum(item.price)} <h6>تومان</h6></del>` : ''}
                        <p>${formatNum(price)}</p>
                        <span>تومان</span>
                      </div>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('');
          if (typeof Swiper !== 'undefined') {
            new Swiper('.related-products-swiper', {
              slidesPerView: 1,
              spaceBetween: 16,
              navigation: {
                nextEl: '.related-next-slide',
                prevEl: '.related-prev-slide',
              },
              breakpoints: {
                640: { slidesPerView: 2 },
                1024: { slidesPerView: 4 },
              },
            });
          }
        }
      } catch {
        // ignore
      }
    }

    // Tabs
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-target');
        tabButtons.forEach((b) => {
          b.classList.remove('text-blue-500');
          b.classList.add('text-gray-500', 'dark:text-gray-300');
        });
        btn.classList.add('text-blue-500');
        btn.classList.remove('text-gray-500', 'dark:text-gray-300');
        tabContents.forEach((c) => {
          c.classList.toggle('hidden', !c.classList.contains(target));
          c.classList.toggle('block', c.classList.contains(target));
        });
      });
    });
  });
})();