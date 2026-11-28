(function () {
  const cfg = window.SHOP_CONFIG || {};
  const OWNER = cfg.GITHUB_OWNER || "";
  const REPO = cfg.GITHUB_REPO || "";
  const BRANCH = cfg.GITHUB_BRANCH || "main";
  const STORAGE_KEY = "layer3d_github_token";

  if (cfg.SHOP_NAME) {
    document.title = `Админ-панель — ${cfg.SHOP_NAME}`;
    document.querySelectorAll("[data-shop-name]").forEach((el) => {
      el.textContent = cfg.SHOP_NAME;
    });
  }
  const repoLabel = document.getElementById("repoNameLabel");
  if (repoLabel && OWNER && REPO) repoLabel.textContent = `${OWNER}/${REPO}`;

  const authSection = document.getElementById("authSection");
  const dashboardSection = document.getElementById("dashboardSection");
  const logoutBtn = document.getElementById("logoutBtn");

  let githubToken = localStorage.getItem(STORAGE_KEY) || "";
  let productsCache = [];
  let productsFileSha = null;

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

  // UTF-8 safe Base64 helpers for GitHub Contents API
  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const clean = String(b64 || "").replace(/\n/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function ghRequest(path, options = {}) {
    const resp = await fetch(`https://api.github.com${path}`, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${githubToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options.headers || {})
      }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.message || `GitHub API HTTP ${resp.status}`);
    }
    return data;
  }

  // Verify token has push access to the repository
  async function verifyToken(token) {
    githubToken = token;
    const repo = await ghRequest(`/repos/${OWNER}/${REPO}`);
    if (repo.permissions && repo.permissions.push === false) {
      throw new Error("У этого токена нет прав на запись (нужно Contents: Read and write).");
    }
    return repo;
  }

  // Resize & compress photo in-browser so uploads are fast and repo stays small
  function compressImageToBase64(file, maxSide = 1400, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Не удалось прочитать файл фото."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Неподдерживаемый формат изображения."));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxSide || height > maxSide) {
            if (width >= height) {
              height = Math.round((height * maxSide) / width);
              width = maxSide;
            } else {
              width = Math.round((width * maxSide) / height);
              height = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl.split(",")[1]);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadImageToGitHub(file) {
    const base64Content = await compressImageToBase64(file);
    const filePath = `images/item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
    await ghRequest(`/repos/${OWNER}/${REPO}/contents/${filePath}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `Upload product image ${filePath}`,
        content: base64Content,
        branch: BRANCH
      })
    });
    return `./${filePath}`;
  }

  async function loadProducts() {
    const tbody = document.getElementById("productsTableBody");
    tbody.innerHTML = `<tr><td colspan="5" style="color: var(--color-shade-50);">Загрузка из GitHub...</td></tr>`;
    try {
      const file = await ghRequest(`/repos/${OWNER}/${REPO}/contents/products.json?ref=${BRANCH}`);
      productsFileSha = file.sha;
      const jsonStr = base64ToUtf8(file.content);
      const parsed = JSON.parse(jsonStr);
      productsCache = Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      if (String(err.message).includes("Not Found") || String(err.message).includes("404")) {
        productsFileSha = null;
        productsCache = [];
      } else {
        tbody.innerHTML = `<tr><td colspan="5" style="color: #b91c1c;">Ошибка загрузки: ${escapeHtml(err.message)}</td></tr>`;
        return;
      }
    }
    renderTable();
  }

  async function saveProductsToGitHub(nextList, commitMessage) {
    const body = {
      message: commitMessage,
      content: utf8ToBase64(JSON.stringify(nextList, null, 2) + "\n"),
      branch: BRANCH
    };
    if (productsFileSha) body.sha = productsFileSha;

    const result = await ghRequest(`/repos/${OWNER}/${REPO}/contents/products.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    productsFileSha = result.content?.sha || productsFileSha;
    productsCache = nextList;
    renderTable();
  }

  function renderTable() {
    const tbody = document.getElementById("productsTableBody");
    const badge = document.getElementById("productsCountBadge");
    if (badge) badge.textContent = `${productsCache.length} шт.`;

    if (!productsCache.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: var(--color-shade-50);">Товаров пока нет. Добавьте первый товар слева!</td></tr>`;
      return;
    }

    tbody.innerHTML = productsCache
      .map((p) => {
        const previewSrc = p.image_url
          ? (p.image_url.startsWith("./")
            ? `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${p.image_url.slice(2)}`
            : p.image_url)
          : "";
        return `
          <tr>
            <td>
              ${previewSrc ? `<img src="${escapeHtml(previewSrc)}" class="table-thumb" alt="" />` : `<div class="table-thumb"></div>`}
            </td>
            <td>
              <div style="font-weight: 600;">${escapeHtml(p.title)}</div>
              <div style="font-size: 12px; color: var(--color-shade-50);">${escapeHtml([p.category, p.material].filter(Boolean).join(" · "))}</div>
            </td>
            <td style="white-space: nowrap; font-weight: 600;">${Number(p.price).toLocaleString("ru-RU")} ${cfg.CURRENCY || "₽"}</td>
            <td>
              <span class="${p.in_stock !== false ? "pill-tag-mint" : "pill-tag-shade"}">${p.in_stock !== false ? "В наличии" : "Под заказ"}</span>
            </td>
            <td style="white-space: nowrap;">
              <button type="button" class="btn btn-outline-light btn-sm" data-edit-id="${escapeHtml(p.id)}">Изм.</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-id="${escapeHtml(p.id)}">Удалить</button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // Export CSV (UTF-8 BOM so Excel opens Cyrillic cleanly)
  function exportProductsCsv() {
    const headers = ["ID", "Название", "Цена", "Категория", "Материал", "Размеры", "В наличии", "Описание", "Фото"];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = productsCache.map((p) => [
      p.id,
      p.title,
      p.price,
      p.category,
      p.material,
      p.dimensions,
      p.in_stock !== false ? "Да" : "Под заказ",
      p.description,
      p.image_url
    ].map(esc).join(";"));

    const csv = "\uFEFF" + [headers.map(esc).join(";"), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `catalog-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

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
  document.getElementById("refreshProductsBtn").addEventListener("click", loadProducts);
  document.getElementById("exportCsvBtn").addEventListener("click", exportProductsCsv);

  // Add / Edit submit
  document.getElementById("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById("productFormAlert");
    const saveBtn = document.getElementById("saveProductBtn");
    hideAlert(alertEl);

    const editId = document.getElementById("prodId").value;
    let imageUrl = document.getElementById("prodExistingImage").value;
    const file = fileInput.files[0];

    saveBtn.disabled = true;
    saveBtn.textContent = "Сохраняем в GitHub...";

    try {
      if (file) {
        imageUrl = await uploadImageToGitHub(file);
      }

      const item = {
        id: editId || `item-${Date.now()}`,
        title: document.getElementById("prodTitle").value.trim(),
        price: Number(document.getElementById("prodPrice").value) || 0,
        category: document.getElementById("prodCategory").value,
        material: document.getElementById("prodMaterial").value.trim(),
        dimensions: document.getElementById("prodDimensions").value.trim(),
        description: document.getElementById("prodDescription").value.trim(),
        image_url: imageUrl,
        in_stock: document.getElementById("prodInStock").checked
      };

      const nextList = editId
        ? productsCache.map((p) => (String(p.id) === String(editId) ? item : p))
        : [item, ...productsCache];

      await saveProductsToGitHub(
        nextList,
        editId ? `Update product: ${item.title}` : `Add product: ${item.title}`
      );

      resetProductForm();
      showAlert(alertEl, "success", "Сохранено в GitHub! Витрина обновится автоматически через ~1 минуту.");
    } catch (err) {
      console.error(err);
      showAlert(alertEl, "error", "Ошибка сохранения: " + (err.message || err));
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = document.getElementById("prodId").value ? "Сохранить изменения" : "Добавить товар";
    }
  });

  // Table Edit / Delete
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
        previewImg.src = item.image_url.startsWith("./")
          ? `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${item.image_url.slice(2)}`
          : item.image_url;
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
      const item = productsCache.find((p) => String(p.id) === String(delBtn.dataset.deleteId));
      if (!item || !confirm(`Удалить товар «${item.title}»?`)) return;
      try {
        const nextList = productsCache.filter((p) => String(p.id) !== String(item.id));
        await saveProductsToGitHub(nextList, `Delete product: ${item.title}`);
      } catch (err) {
        alert("Ошибка удаления: " + err.message);
      }
    }
  });

  // Login form
  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = document.getElementById("tokenInput").value.trim();
    const alertEl = document.getElementById("loginAlert");
    const btn = document.getElementById("loginSubmit");
    hideAlert(alertEl);
    btn.disabled = true;
    btn.textContent = "Проверяем ключ...";

    try {
      await verifyToken(token);
      localStorage.setItem(STORAGE_KEY, token);
      showDashboard();
    } catch (err) {
      githubToken = "";
      showAlert(alertEl, "error", "Ключ не подошёл: " + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Войти";
    }
  });

  logoutBtn.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    githubToken = "";
    authSection.style.display = "block";
    dashboardSection.style.display = "none";
    logoutBtn.style.display = "none";
    document.getElementById("tokenInput").value = "";
  });

  function showDashboard() {
    authSection.style.display = "none";
    dashboardSection.style.display = "block";
    logoutBtn.style.display = "inline-flex";
    loadProducts();
  }

  // Auto-login if token already saved in this browser
  if (githubToken) {
    verifyToken(githubToken)
      .then(() => showDashboard())
      .catch(() => {
        localStorage.removeItem(STORAGE_KEY);
        githubToken = "";
      });
  }
})();
