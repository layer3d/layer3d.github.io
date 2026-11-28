(function () {
  const cfg = window.SHOP_CONFIG || {};
  const isSupabaseConfigured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  const isWorkerConfigured = Boolean(cfg.TELEGRAM_WORKER_URL);

  const supabaseClient = isSupabaseConfigured && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

  // Built-in SVG placeholder generator so demo products look crisp without external images
  function makeSvgThumb(label, shapeSvg) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
      <rect width="600" height="450" fill="#f3f3ec"/>
      <g transform="translate(300,205)" stroke="#000000" stroke-width="3" fill="none">${shapeSvg}</g>
      <text x="300" y="385" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="16" fill="#71717a">${label}</text>
    </svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  }

  const DEMO_PRODUCTS = [
    {
      id: "demo-1",
      title: "Геометрическая ваза «Оригами»",
      price: 1490,
      category: "Декор",
      material: "Матовый PLA",
      dimensions: "18 × 11 см",
      description: "Минималистичная ребристая ваза для сухоцветов. Печатается в матовом чёрном, молочном или мятном цвете.",
      image_url: makeSvgThumb("Матовый PLA · 18 см", '<polygon points="0,-95 65,-35 45,85 -45,85 -65,-35"/><polyline points="-65,-35 0,0 65,-35"/><line x1="0" y1="0" x2="0" y2="85"/>'),
      in_stock: true
    },
    {
      id: "demo-2",
      title: "Подставка под геймпад и наушники",
      price: 1290,
      category: "Гаджеты",
      material: "PETG",
      dimensions: "22 × 12 см",
      description: "Устойчивая подставка для DualSense / Xbox контроллера с каналом для провода зарядки.",
      image_url: makeSvgThumb("PETG · Ударопрочный", '<rect x="-75" y="-55" width="150" height="90" rx="18"/><circle cx="-35" cy="-10" r="14"/><circle cx="35" cy="-10" r="14"/><line x1="-50" y1="65" x2="50" y2="65"/><line x1="0" y1="35" x2="0" y2="65"/>'),
      in_stock: true
    },
    {
      id: "demo-3",
      title: "Коллекционная фигурка «Кибер-Самурай»",
      price: 2600,
      category: "Фигурки",
      material: "Фотополимер (SLA)",
      dimensions: "Высота 14 см",
      description: "Сверхдетализированная печать 0.05 мм, помыта и дозасвечена. Готова под роспись или в сером грунте.",
      image_url: makeSvgThumb("Фотополимер · 0.05 мм", '<circle cx="0" cy="-60" r="24"/><polygon points="0,-32 45,25 30,85 -30,85 -45,25"/><line x1="-65" y1="-15" x2="65" y2="-15"/>'),
      in_stock: true
    },
    {
      id: "demo-4",
      title: "Органайзер для рабочего стола",
      price: 990,
      category: "Гаджеты",
      material: "PLA+",
      dimensions: "16 × 10 × 8 см",
      description: "Модульный держатель для флешек, SD-карт, ручек и смартфона. Наводим порядок на столе.",
      image_url: makeSvgThumb("PLA+ · Модульный", '<rect x="-80" y="-40" width="160" height="90" rx="8"/><line x1="-25" y1="-40" x2="-25" y2="50"/><line x1="30" y1="-40" x2="30" y2="50"/><line x1="-25" y1="5" x2="30" y2="5"/>'),
      in_stock: true
    },
    {
      id: "demo-5",
      title: "Кашпо «Полигональный кот»",
      price: 1150,
      category: "Декор",
      material: "PLA",
      dimensions: "11 × 11 см",
      description: "Стильное кашпо для суккулентов и кактусов с дренажным отверстием и поддоном.",
      image_url: makeSvgThumb("PLA · С поддоном", '<polygon points="-55,-20 -35,-75 -10,-30 10,-30 35,-75 55,-20 45,65 -45,65"/><circle cx="-18" cy="5" r="4"/><circle cx="18" cy="5" r="4"/>'),
      in_stock: true
    },
    {
      id: "demo-6",
      title: "Усиленный кронштейн / шестерня на заказ",
      price: 850,
      category: "Детали",
      material: "PETG / ABS",
      dimensions: "По вашим размерам",
      description: "Восстановление сломанных пластиковых деталей бытовой техники, креплений и корпусов электроники.",
      image_url: makeSvgThumb("PETG · Точная геометрия", '<circle cx="0" cy="0" r="62"/><circle cx="0" cy="0" r="24"/><line x1="0" y1="-82" x2="0" y2="-62"/><line x1="0" y1="62" x2="0" y2="82"/><line x1="-82" y1="0" x2="-62" y2="0"/><line x1="62" y1="0" x2="82" y2="0"/>'),
      in_stock: true
    }
  ];

  let allProducts = [];
  let activeCategory = "Все";
  let searchQuery = "";
  let selectedProduct = null;

  // Apply branding from config.js
  function initBranding() {
    if (cfg.SHOP_NAME) {
      document.title = `${cfg.SHOP_NAME} — 3D-печать и моделирование на заказ`;
      document.querySelectorAll("[data-shop-name]").forEach((el) => {
        el.textContent = cfg.SHOP_NAME;
      });
    }
    if (cfg.SHOP_CITY) {
      document.querySelectorAll("[data-shop-city]").forEach((el) => {
        el.textContent = cfg.SHOP_CITY;
      });
    }
    const yearEl = document.getElementById("currentYear");
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    const footerTg = document.getElementById("footerTelegram");
    if (footerTg && cfg.TELEGRAM_CONTACT && cfg.TELEGRAM_CONTACT !== "@your_friend_telegram") {
      const handle = cfg.TELEGRAM_CONTACT.replace(/^@/, "");
      footerTg.innerHTML = `Telegram: <a href="https://t.me/${encodeURIComponent(handle)}" target="_blank" rel="noopener" style="color: var(--color-link-mint); text-decoration: underline;">@${escapeHtml(handle)}</a>`;
    }

    if (!isSupabaseConfigured) {
      const banner = document.getElementById("demoBanner");
      if (banner) banner.style.display = "flex";
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatPrice(value) {
    const num = Number(value) || 0;
    return `${num.toLocaleString("ru-RU")} ${cfg.CURRENCY || "₽"}`;
  }

  async function loadProducts() {
    const grid = document.getElementById("productGrid");
    if (!grid) return;

    if (!supabaseClient) {
      allProducts = DEMO_PRODUCTS;
      renderProducts();
      return;
    }

    grid.innerHTML = `<div class="empty-state">Загружаем каталог...</div>`;
    const { data, error } = await supabaseClient
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Supabase error:", error);
      grid.innerHTML = `<div class="empty-state">Не удалось загрузить каталог. Проверьте настройки Supabase в <code>config.js</code>.</div>`;
      return;
    }

    allProducts = data || [];
    renderProducts();
  }

  function renderProducts() {
    const grid = document.getElementById("productGrid");
    const countEl = document.getElementById("catalogCount");
    if (!grid) return;

    const q = searchQuery.trim().toLowerCase();
    const filtered = allProducts.filter((p) => {
      const matchCat = activeCategory === "Все" || (p.category || "Декор") === activeCategory;
      const hay = `${p.title} ${p.description} ${p.material} ${p.category}`.toLowerCase();
      const matchQuery = !q || hay.includes(q);
      return matchCat && matchQuery;
    });

    if (countEl) {
      countEl.textContent = `Показано: ${filtered.length}`;
    }

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state">По вашему фильтру пока нет товаров. Попробуйте выбрать другую категорию или закажите печать своей модели ниже.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const imgSrc = p.image_url || makeSvgThumb(p.material || "3D-печать", '<polygon points="0,-70 60,-35 60,35 0,70 -60,35 -60,-35"/>');
        const stockTag = p.in_stock === false
          ? `<span class="pill-tag-shade">Под заказ</span>`
          : `<span class="pill-tag-mint">В наличии</span>`;
        const metaParts = [p.category, p.material, p.dimensions].filter(Boolean).join(" · ");

        return `
          <article class="product-card">
            <div class="product-media">
              <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.title)}" loading="lazy" />
              <div class="product-badge-wrap">${stockTag}</div>
            </div>
            <div class="product-body">
              <div class="product-meta">${escapeHtml(metaParts)}</div>
              <h3 class="product-title">${escapeHtml(p.title)}</h3>
              <p class="product-desc">${escapeHtml(p.description || "")}</p>
              <div class="product-footer">
                <div class="product-price">${formatPrice(p.price)}</div>
                <button type="button" class="btn btn-primary-pill btn-sm" data-order-id="${escapeHtml(p.id)}">
                  Заказать
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // Order Modal controls
  function openOrderModal(product) {
    selectedProduct = product;
    const modal = document.getElementById("orderModal");
    const summary = document.getElementById("modalProductSummary");
    const alertEl = document.getElementById("productOrderAlert");
    const form = document.getElementById("productOrderForm");

    if (form) form.reset();
    if (alertEl) {
      alertEl.className = "alert";
      alertEl.textContent = "";
    }

    const imgSrc = product.image_url || "";
    summary.innerHTML = `
      ${imgSrc ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(product.title)}" />` : ""}
      <div>
        <div style="font-weight: 600; font-size: 15px;">${escapeHtml(product.title)}</div>
        <div style="font-size: 13px; color: var(--color-shade-50);">${escapeHtml(product.material || "")} · <strong>${formatPrice(product.price)}</strong></div>
      </div>
    `;

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeOrderModal() {
    const modal = document.getElementById("orderModal");
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    selectedProduct = null;
  }

  // Send order to Supabase + Cloudflare Worker (Telegram)
  async function submitOrder(payload) {
    const results = { dbSaved: false, tgSent: false, demo: false };

    if (!isSupabaseConfigured && !isWorkerConfigured) {
      results.demo = true;
      return results;
    }

    if (supabaseClient) {
      const { error } = await supabaseClient.from("orders").insert([{
        order_type: payload.order_type,
        product_title: payload.product_title,
        price: payload.price || 0,
        quantity: payload.quantity || 1,
        material: payload.material || "",
        color: payload.color || "",
        customer_name: payload.customer_name,
        customer_contact: payload.customer_contact,
        comment: payload.comment || "",
        status: "Новый"
      }]);
      if (error) {
        console.error("Failed to save order to Supabase:", error);
      } else {
        results.dbSaved = true;
      }
    }

    if (isWorkerConfigured) {
      const resp = await fetch(cfg.TELEGRAM_WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) {
        throw new Error(`Telegram worker returned HTTP ${resp.status}`);
      }
      results.tgSent = true;
    }

    return results;
  }

  function showAlert(el, type, text) {
    el.className = `alert show alert-${type}`;
    el.textContent = text;
  }

  function bindEvents() {
    const closeBannerBtn = document.getElementById("closeDemoBanner");
    if (closeBannerBtn) {
      closeBannerBtn.addEventListener("click", () => {
        document.getElementById("demoBanner").style.display = "none";
      });
    }

    // Category filter buttons
    const filtersWrap = document.getElementById("categoryFilters");
    if (filtersWrap) {
      filtersWrap.addEventListener("click", (e) => {
        const btn = e.target.closest(".filter-pill");
        if (!btn) return;
        filtersWrap.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeCategory = btn.dataset.category;
        renderProducts();
      });
    }

    // Search input
    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        searchQuery = e.target.value;
        renderProducts();
      });
    }

    // Click "Заказать" on product card
    const grid = document.getElementById("productGrid");
    if (grid) {
      grid.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-order-id]");
        if (!btn) return;
        const product = allProducts.find((p) => String(p.id) === String(btn.dataset.orderId));
        if (product) openOrderModal(product);
      });
    }

    // Close modal
    const closeBtn = document.getElementById("closeOrderModal");
    const modal = document.getElementById("orderModal");
    if (closeBtn) closeBtn.addEventListener("click", closeOrderModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeOrderModal();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeOrderModal();
    });

    // Submit product order modal
    const productOrderForm = document.getElementById("productOrderForm");
    if (productOrderForm) {
      productOrderForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!selectedProduct) return;

        const submitBtn = document.getElementById("productOrderSubmit");
        const alertEl = document.getElementById("productOrderAlert");
        const fd = new FormData(productOrderForm);

        const payload = {
          order_type: "Каталог",
          product_title: selectedProduct.title,
          price: Number(selectedProduct.price) || 0,
          quantity: Number(fd.get("quantity")) || 1,
          material: selectedProduct.material || "",
          color: String(fd.get("color") || "").trim(),
          customer_name: String(fd.get("customer_name") || "").trim(),
          customer_contact: String(fd.get("customer_contact") || "").trim(),
          comment: String(fd.get("comment") || "").trim()
        };

        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";

        try {
          const res = await submitOrder(payload);
          if (res.demo) {
            showAlert(alertEl, "success", "Демо-заказ принят! После подключения Cloudflare Worker и Supabase заявка будет мгновенно приходить другу в Telegram.");
          } else {
            showAlert(alertEl, "success", "Заказ отправлен! Мастер скоро свяжется с вами.");
            productOrderForm.reset();
          }
        } catch (err) {
          console.error(err);
          showAlert(alertEl, "error", "Ошибка отправки. Проверьте адрес TELEGRAM_WORKER_URL в config.js.");
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "Подтвердить заказ";
        }
      });
    }

    // Submit custom 3D-print order form
    const customForm = document.getElementById("customOrderForm");
    if (customForm) {
      customForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById("customOrderSubmit");
        const alertEl = document.getElementById("customOrderAlert");
        const fd = new FormData(customForm);

        const payload = {
          order_type: "Печать на заказ",
          product_title: "Индивидуальная 3D-печать",
          price: 0,
          quantity: 1,
          material: String(fd.get("material") || ""),
          color: String(fd.get("color") || "").trim(),
          customer_name: String(fd.get("customer_name") || "").trim(),
          customer_contact: String(fd.get("customer_contact") || "").trim(),
          comment: String(fd.get("comment") || "").trim()
        };

        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";

        try {
          const res = await submitOrder(payload);
          if (res.demo) {
            showAlert(alertEl, "success", "Демо-заявка оформлена! Когда подключите Telegram-бота в config.js, она сразу придёт другу в чат.");
          } else {
            showAlert(alertEl, "success", "Заявка отправлена в Telegram! Мы рассчитаем стоимость и ответим вам.");
            customForm.reset();
          }
        } catch (err) {
          console.error(err);
          showAlert(alertEl, "error", "Не удалось отправить заявку. Проверьте настройки в config.js.");
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "Отправить заявку в Telegram";
        }
      });
    }
  }

  initBranding();
  bindEvents();
  loadProducts();
})();
