// ---------- 状态 ----------
let token = null;
let menuData = { red: [], yellow: [], white: [] };
let editingId = null;

// ---------- 登录 ----------
async function adminLogin() {
  const password = document.getElementById('passwordInput').value;
  const errEl = document.getElementById('loginError');
  errEl.textContent = '';

  try {
    const res = await fetch('/api/auth/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    const data = await res.json();
    if (!res.ok) { errEl.textContent = data.error; return; }

    token = data.token;
    document.getElementById('loginOverlay').classList.add('hidden');
    document.getElementById('mainUI').style.display = 'block';

    await Promise.all([loadMenu(), loadRevenue(), loadQrConfig()]);
  } catch (e) {
    errEl.textContent = '网络错误';
  }
}

document.getElementById('passwordInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') adminLogin();
});

function logout() {
  token = null;
  document.getElementById('loginOverlay').classList.remove('hidden');
  document.getElementById('mainUI').style.display = 'none';
  document.getElementById('passwordInput').value = '';
}

// ---------- 收款码配置 ----------
async function loadQrConfig() {
  try {
    const res = await fetch('/api/config');
    const config = await res.json();
    document.getElementById('wechatQrUrl').value = config.wechat_qr || '';
    document.getElementById('alipayQrUrl').value = config.alipay_qr || '';
  } catch (e) { /* ignore */ }
}

async function saveQrConfig() {
  const wechat_qr = document.getElementById('wechatQrUrl').value.trim();
  const alipay_qr = document.getElementById('alipayQrUrl').value.trim();

  try {
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ wechat_qr, alipay_qr })
    });
    if (!res.ok) { alert('保存失败'); return; }
    alert('收款码配置已保存');
  } catch (e) { alert('保存失败'); }
}

// ---------- 加载数据 ----------
async function loadMenu() {
  try {
    const res = await fetch('/api/menu/all', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    menuData = await res.json();
    renderMenu();
  } catch (e) { console.error(e); }
}

async function loadRevenue() {
  try {
    const res = await fetch('/api/admin/revenue', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    document.getElementById('todayRevenue').textContent = '¥' + data.today.revenue;
    document.getElementById('todayOrders').textContent = data.today.order_count + ' 单';

    const historyEl = document.getElementById('historyRevenue');
    historyEl.innerHTML = '<div class="rev-label">历史营业额（近30天）</div>' +
      (data.history.length === 0
        ? '<div style="color:#555;font-size:12px;">暂无记录</div>'
        : data.history.map(h => `
          <div class="history-item">
            <span class="history-date">${h.date}</span>
            <span class="history-amount">¥${h.revenue} <span style="color:#666;font-weight:400;">${h.order_count}单</span></span>
          </div>
        `).join(''));
  } catch (e) { /* ignore */ }
}

// ---------- 渲染菜单列表 ----------
function renderMenu() {
  const container = document.getElementById('menuGroups');
  const tierOrder = ['red', 'yellow', 'white'];
  const tierNames = { red: '🔴 红盘 15元', yellow: '🟡 黄盘 10元', white: '⚪ 白盘 5元' };

  container.innerHTML = tierOrder.map(tier => {
    const items = menuData[tier] || [];
    return `
      <div class="tier-section">
        <span class="tier-title ${tier}">${tierNames[tier]}</span>
        ${items.map(item => `
          <div class="dish-row ${item.available ? '' : 'unavailable'}">
            <div class="dish-row-main">
              <span class="dish-row-name">${esc(item.name)}</span>
              ${item.image_url ? '<span class="dish-has-img">🖼</span>' : ''}
              <span class="dish-row-price">¥${item.price}</span>
            </div>
            <div class="dish-row-actions">
              <button class="btn-toggle" onclick="toggleDish(${item.id})">${item.available ? '上架中' : '已售罄'}</button>
              <button class="btn-edit" onclick="showEditModal(${item.id})">编辑</button>
              <button class="btn-delete" onclick="deleteDish(${item.id})">删除</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }).join('');
}

// ---------- 新增/编辑弹窗 ----------
function showAddModal() {
  editingId = null;
  document.getElementById('dishModalTitle').textContent = '新增菜品';
  document.getElementById('dishName').value = '';
  document.getElementById('dishTier').value = 'red';
  document.getElementById('dishPrice').value = '15';
  document.getElementById('dishImage').value = '';
  document.getElementById('dishModal').classList.add('show');
}

function showEditModal(id) {
  let item = null;
  for (const tier of ['red', 'yellow', 'white']) {
    item = menuData[tier].find(i => i.id === id);
    if (item) break;
  }
  if (!item) return;

  editingId = id;
  document.getElementById('dishModalTitle').textContent = '编辑菜品';
  document.getElementById('dishName').value = item.name;
  document.getElementById('dishTier').value = item.price_tier;
  document.getElementById('dishPrice').value = item.price;
  document.getElementById('dishImage').value = item.image_url || '';
  document.getElementById('dishModal').classList.add('show');
}

function closeDishModal(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('dishModal').classList.remove('show');
}

async function saveDish() {
  const name = document.getElementById('dishName').value.trim();
  const price_tier = document.getElementById('dishTier').value;
  const price = parseInt(document.getElementById('dishPrice').value);
  const image_url = document.getElementById('dishImage').value.trim();

  if (!name) return alert('请输入菜品名称');
  if (!price || price <= 0) return alert('请输入有效价格');

  const body = { name, price_tier, price, image_url };
  const url = editingId
    ? `/api/admin/menu/${editingId}`
    : '/api/admin/menu';
  const method = editingId ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(body)
    });
    if (!res.ok) { const d = await res.json(); alert(d.error); return; }

    closeDishModal();
    await loadMenu();
  } catch (e) { alert('保存失败'); }
}

// ---------- 操作 ----------
async function toggleDish(id) {
  try {
    await fetch(`/api/admin/menu/${id}/toggle`, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    await loadMenu();
  } catch (e) { alert('操作失败'); }
}

async function deleteDish(id) {
  if (!confirm('确认删除该菜品？')) return;
  try {
    await fetch(`/api/admin/menu/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    await loadMenu();
  } catch (e) { alert('删除失败'); }
}

// ---------- 工具 ----------
function esc(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

setInterval(loadRevenue, 30000);
