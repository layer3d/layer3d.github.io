(function () {
  const cfg = window.SHOP_CONFIG || {};
  const isConfigured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);

  if (cfg.SHOP_NAME) {
    document.title = `Админ-панель — ${cfg.SHOP_NAME}`;
    document.querySelectorAll("[data-shop-name]").forEach((el) => {
      el.textContent = cfg.SHOP_NAME;
    });
  }

  const setupMissingBox = document.getElementById("setupMissingBox");
  const authSection = document.getElementById("authSection");
  const dashboardSection = document.getElementById("dashboardSection");
  const logoutBtn = document.getElementById("logoutBtn");

  if (!isConfigured || !window.supabase) {
    setupMissingBox.style.display = "block";
    return;
  }

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  let productsCache = [];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showAlert(el, type, text) {
    el.className = `alert show alert-${type}`;
    el.textContent = text;
  }

  function hideAlert(el) {
    el.className = "alert";
    el.textContent = "";
  }

  async function checkSession() {
    const { data } = await sb.auth.getSession();
    const user = data?.session?.user;
    if (user) {
      authSection.style.display = "none";
      dashboardSection.style.display = "block";
      logoutBtn.style.display = "inline-flex";
      document.getElementById("adminUserLabel").textContent = `Вы вошли как ${user.email}`;
      loadProducts();
      loadOrders();
    } else {
      authSection.style.display = "block";
      dashboardSection.style.display = "none";
      logoutBtn.style.display = "none";
    }
  }

  // Login
  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const alertEl = document.getElementById("loginAlert");
    const btn = document.getElementById("loginSubmit");

    hideAlert(alertEl);
    btn.disabled = true;
    btn.textContent = "Входим...";

    const { error } = await sb.auth.signInWithPassword({ email, password });
    btn.disabled = false;
    btn.textContent = "Войти";

    if (error) {
      showAlert(alertEl, "error", "Неверный email или пароль.");
      return;
    }
    checkSession();
  });

  // Logout
  logoutBtn.addEventListener("click", async () => {
    await sb.auth.signOut();
    checkSession();
  });

  // Tabs
  document.querySelectorAll(".admin-tabs .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".admin-tabs .filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.tab;
      document.getElementById("tabProducts").style.display = tab === "products" ? "grid" : "none";
      document.getElementById("tabOrders").style.display = tab === "orders" ? "block" : "none";
      if (tab === "orders") loadOrders();
    });
  });

  // Photo preview
  const fileInput = document.getElementById("prodImage");
  const previewImg = document.getElementById("imagePreview");
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      previewImg.src = ev.target.result;
      previewImg.classList.add("show");
    };
    reader.readAsDataURL(file);
  });

  // Upload image to Supabase Storage bucket "product-images"
  async function uploadImage(file) {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const fileName = `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: uploadError } = await sb.storage
      .from("product-images")
      .upload(fileName, file, { cacheControl: "3600", upsert: false });

    if (uploadError) throw uploadError;

    const { data } = sb.storage.from("product-images").getPublicUrl(fileName);
    return data.publicUrl;
  }

  function resetProductForm() {
    document.getElementById("productForm").reset();
    document.getElementById("prodId").value = "";
    document.getElementById("prodExistingImage").value = "";
    document.getElementById("prodInStock").checked = true;
    document.getElementById("productFormTitle").textContent = "Добавить товар";
    document.getElementById("saveProductBtn").textContent = "Добавить товар";
    document.getElementById("cancelEditBtn").style.display = "none";
    previewImg.src = "";
    previewImg.classList.remove("show");
    hideAlert(document.getElementById("productFormAlert"));
  }

  document.getElementById("cancelEditBtn").addEventListener("click", resetProductForm);

  // Add / Edit Product submit
  document.getElementById("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById("productFormAlert");
    const saveBtn = document.getElementById("saveProductBtn");
    hideAlert(alertEl);

    const editId = document.getElementById("prodId").value;
    let imageUrl = document.getElementById("prodExistingImage").value;
    const file = fileInput.files[0];

    saveBtn.disabled = true;
    saveBtn.textContent = "Сохраняем...";

    try {
      if (file) {
        if (file.size > 5 * 1024 * 1024) {
          throw new Error("Файл слишком большой (максимум 5 МБ).");
        }
        imageUrl = await uploadImage(file);
      }

      const record = {
        title: document.getElementById("prodTitle").value.trim(),
        price: Number(document.getElementById("prodPrice").value) || 0,
        category: document.getElementById("prodCategory").value,
        material: document.getElementById("prodMaterial").value.trim(),
        dimensions: document.getElementById("prodDimensions").value.trim(),
        description: document.getElementById("prodDescription").value.trim(),
        in_stock: document.getElementById("prodInStock").checked,
        image_url: imageUrl
      };

      if (editId) {
        const { error } = await sb.from("products").update(record).eq("id", editId);
        if (error) throw error;
        showAlert(alertEl, "success", "Товар обновлён!");
      } else {
        const { error } = await sb.from("products").insert([record]);
        if (error) throw error;
        showAlert(alertEl, "success", "Товар добавлен на сайт!");
      }

      resetProductForm();
      showAlert(alertEl, "success", editId ? "Изменения сохранены!" : "Товар успешно добавлен!");
      loadProducts();
    } catch (err) {
      console.error(err);
      showAlert(alertEl, "error", err.message || "Ошибка сохранения товара.");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = document.getElementById("prodId").value ? "Сохранить изменения" : "Добавить товар";
    }
  });

  // Load products table
  async function loadProducts() {
    const tbody = document.getElementById("productsTableBody");
    const { data, error } = await sb
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: #b91c1c;">Ошибка загрузки: ${escapeHtml(error.message)}</td></tr>`;
      return;
    }

    productsCache = data || [];
    if (!productsCache.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: var(--color-shade-50);">Товаров пока нет. Добавьте первый товар слева!</td></tr>`;
      return;
    }

    tbody.innerHTML = productsCache
      .map((p) => `
        <tr>
          <td>
            ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" class="table-thumb" alt="" />` : `<div class="table-thumb"></div>`}
          </td>
          <td>
            <div style="font-weight: 600;">${escapeHtml(p.title)}</div>
            <div style="font-size: 12px; color: var(--color-shade-50);">${escapeHtml([p.category, p.material].filter(Boolean).join(" · "))}</div>
          </td>
          <td style="white-space: nowrap; font-weight: 600;">${Number(p.price).toLocaleString("ru-RU")} ${cfg.CURRENCY || "₽"}</td>
          <td>
            <span class="${p.in_stock ? "pill-tag-mint" : "pill-tag-shade"}">${p.in_stock ? "В наличии" : "Под заказ"}</span>
          </td>
          <td style="white-space: nowrap;">
            <button type="button" class="btn btn-outline-light btn-sm" data-edit-id="${escapeHtml(p.id)}">Изм.</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-id="${escapeHtml(p.id)}">Удалить</button>
          </td>
        </tr>
      `)
      .join("");
  }

  // Edit / Delete actions on products table
  document.getElementById("productsTableBody").addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-id]");
    if (editBtn) {
      const item = productsCache.find((p) => String(p.id) === String(editBtn.dataset.editId));
      if (!item) return;
      document.getElementById("prodId").value = item.id;
      document.getElementById("prodExistingImage").value = item.image_url || "";
      document.getElementById("prodTitle").value = item.title || "";
      document.getElementById("prodPrice").value = item.price || 0;
      document.getElementById("prodCategory").value = item.category || "Декор";
      document.getElementById("prodMaterial").value = item.material || "";
      document.getElementById("prodDimensions").value = item.dimensions || "";
      document.getElementById("prodDescription").value = item.description || "";
      document.getElementById("prodInStock").checked = item.in_stock !== false;

      if (item.image_url) {
        previewImg.src = item.image_url;
        previewImg.classList.add("show");
      } else {
        previewImg.classList.remove("show");
      }

      document.getElementById("productFormTitle").textContent = "Редактировать товар";
      document.getElementById("saveProductBtn").textContent = "Сохранить изменения";
      document.getElementById("cancelEditBtn").style.display = "inline-flex";
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const delBtn = e.target.closest("[data-delete-id]");
    if (delBtn) {
      if (!confirm("Удалить этот товар из каталога?")) return;
      const { error } = await sb.from("products").delete().eq("id", delBtn.dataset.deleteId);
      if (error) {
        alert("Ошибка удаления: " + error.message);
      } else {
        loadProducts();
      }
    }
  });

  // Load orders table
  async function loadOrders() {
    const tbody = document.getElementById("ordersTableBody");
    const { data, error } = await sb
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: #b91c1c;">Ошибка загрузки заказов: ${escapeHtml(error.message)}</td></tr>`;
      return;
    }

    if (!data || !data.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: var(--color-shade-50);">Заказов пока нет.</td></tr>`;
      return;
    }

    const statuses = ["Новый", "В работе", "Готов", "Выдан"];
    tbody.innerHTML = data
      .map((o) => {
        const dt = o.created_at ? new Date(o.created_at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
        const details = [
          o.quantity > 1 ? `Кол-во: ${o.quantity}` : "",
          o.material ? `Материал: ${o.material}` : "",
          o.color ? `Цвет: ${o.color}` : "",
          o.comment
        ].filter(Boolean).join(" · ");

        return `
          <tr>
            <td style="white-space: nowrap; color: var(--color-shade-50);">${escapeHtml(dt)}</td>
            <td>
              <div style="font-weight: 600;">${escapeHtml(o.customer_name)}</div>
              <div style="font-size: 12px;">${escapeHtml(o.customer_contact)}</div>
            </td>
            <td>
              <span class="pill-tag-shade" style="margin-bottom: 4px;">${escapeHtml(o.order_type || "Заказ")}</span>
              <div style="font-weight: 500;">${escapeHtml(o.product_title)}</div>
              ${o.price ? `<div style="font-size: 12px; color: var(--color-shade-50);">${Number(o.price).toLocaleString("ru-RU")} ${cfg.CURRENCY || "₽"}</div>` : ""}
            </td>
            <td style="max-width: 280px; font-size: 13px; color: var(--color-shade-60);">${escapeHtml(details || "—")}</td>
            <td>
              <select class="text-select" style="min-height: 36px; padding: 6px 10px; font-size: 13px;" data-order-status-id="${escapeHtml(o.id)}">
                ${statuses.map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  document.getElementById("ordersTableBody").addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-order-status-id]");
    if (!sel) return;
    const { error } = await sb.from("orders").update({ status: sel.value }).eq("id", sel.dataset.orderStatusId);
    if (error) alert("Не удалось обновить статус: " + error.message);
  });

  document.getElementById("refreshProductsBtn").addEventListener("click", loadProducts);
  document.getElementById("refreshOrdersBtn").addEventListener("click", loadOrders);

  checkSession();
})();
