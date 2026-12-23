(function () {
  const { esc, safeImg, formatNum, apiFetch } = window.SanoRuntime;

  function renderProductCardSlide(product) {
    const discountPercent =
      product.offer_price && product.price
        ? Math.round(100 - (product.offer_price / product.price) * 100)
        : product.offer || null;
    const img1 = safeImg(product.images?.[0]?.image_url);
    const img2 = safeImg(product.images?.[1]?.image_url || product.images?.[0]?.image_url);
    const rating = product.average_rating ?? product.rating ?? 5.0;
    const finalPrice = product.offer_price ?? product.price;

    return `
      <div class="swiper-slide product-card group">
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
          ${discountPercent ? `<span class="product-card_badge">${esc(discountPercent)}% تخفیف</span>` : ''}
        </div>

        <a href="product-details.html?id=${encodeURIComponent(product.id)}" class="sano-card-media">
          <img class="sano-img-primary" src="${esc(img1)}" alt="${esc(product.name)}" />
          <img class="sano-img-secondary opacity-0" src="${esc(img2)}" alt="${esc(product.name)}" />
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
  }

  async function renderPopularCategories() {
    const container = document.getElementById('popular-categories');
    if (!container) return;

    try {
      const res = await apiFetch('/api/market/categories/');
      const categories = await res.json();

      const imageMap = {
        electronics: '5.png',
        clothing: '1.webp',
        books: '9.png',
        home_appliances: '7.png',
        beauty: '8.png',
        toys: '10.png',
        sports: '6.png',
        food: '11.png',
        automotive: '5.webp',
        jewelry: '3.webp',
        furniture: '4.webp',
        medical: '2.jpg',
        music: 'default.png',
        others: 'default.png',
      };

      container.innerHTML = categories
        .map((cat) => {
          const imgName = imageMap[cat.key] || 'default.png';
          return `
            <a href="shop.html?category=${encodeURIComponent(cat.key)}" class="group flex-shrink-0 flex flex-col items-center w-[100px] lg:w-[120px] cursor-pointer mr-6 p-2">
              <img src="./images/category/${esc(imgName)}"
                class="w-[100px] h-[100px] lg:w-[120px] lg:h-[120px] object-cover group-hover:opacity-90 duration-300 rounded-lg"
                alt="${esc(cat.label)}" />
              <p class="pt-2 text-sm lg:text-base line-clamp-1 text-center">${esc(cat.label)}</p>
            </a>
          `;
        })
        .join('');
    } catch {
      container.innerHTML = `<p class="text-red-500 text-sm">خطا در بارگذاری دسته‌بندی‌ها</p>`;
    }
  }

  async function loadLatestProducts() {
    const swiperWrapper = document.querySelector('.LatestProducts .swiper-wrapper');
    if (!swiperWrapper) return;
    try {
      const res = await apiFetch('/api/market/products/');
      const data = await res.json();
      swiperWrapper.innerHTML = (data.results || []).map(renderProductCardSlide).join('');

      if (window.latestProductsSwiper) {
        window.latestProductsSwiper.update();
      } else if (typeof Swiper !== 'undefined') {
        window.latestProductsSwiper = new Swiper('.LatestProducts', {
          slidesPerView: 1,
          spaceBetween: 20,
          navigation: {
            nextEl: '.LatestProducts-next-slide',
            prevEl: '.LatestProducts-prev-slide',
          },
          breakpoints: {
            640: { slidesPerView: 2 },
            1024: { slidesPerView: 3 },
            1280: { slidesPerView: 4 },
          },
        });
      }
    } catch {
      // ignore
    }
  }

  async function loadBestSellingProducts() {
    const swiperWrapper = document.querySelector('.BestSelling .swiper-wrapper');
    if (!swiperWrapper) return;
    try {
      const res = await apiFetch('/api/market/products/?ordering=-sold_count');
      const data = await res.json();
      swiperWrapper.innerHTML = (data.results || []).map(renderProductCardSlide).join('');

      if (window.bestSellingSwiper) {
        window.bestSellingSwiper.update();
      } else if (typeof Swiper !== 'undefined') {
        window.bestSellingSwiper = new Swiper('.BestSelling', {
          slidesPerView: 1,
          spaceBetween: 20,
          navigation: {
            nextEl: '.BestSelling-next-slide',
            prevEl: '.BestSelling-prev-slide',
          },
          breakpoints: {
            640: { slidesPerView: 2 },
            1024: { slidesPerView: 3 },
            1280: { slidesPerView: 4 },
          },
        });
      }
    } catch {
      // ignore
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    await Promise.all([
      renderPopularCategories(),
      loadLatestProducts(),
      loadBestSellingProducts(),
    ]);
  });
})();
