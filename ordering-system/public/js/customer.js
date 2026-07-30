const state = {
  tableId: null,
  broth: 'both',
  spicyLevel: '麻辣',
  secondBroth: '菌汤',
  menu: { red: [], yellow: [], white: [] },
  cart: {},
  currentTier: 'red',
  orderId: null,
  dinerCount: 2,
  oilCount: 0,
};

async function init() {
  const match = window.location.pathname.match(/\/table\/(\d+)/);
  state.tableId = match ? parseInt(match[1]) : 1;

  document.getElementById('tableNum').textContent = state.tableId + ' 号桌';

  // 并行请求，不串行等待
  await Promise.all([loadTableState(), loadMenu()]);

  document.getElementById('cartPrice').textContent = '¥0';
  updateSauceSubtotal();
  updateSecondBrothVisibility();
}

async function loadTableState() {
  try {
    const res = await fetch(`/api/table/${state.tableId}`);
    const data = await res.json();
    document.getElementById('tableStatus').textContent = data.table.status === 'occupied' ? '就餐中' : '空闲';

    if (data.order) {
      state.orderId = data.order.id;
      state.broth = data.order.hotpot_type;
      state.spicyLevel = data.order.spicy_level || '麻辣';
      state.secondBroth = data.order.second_broth || '菌汤';
      state.dinerCount = data.order.diner_count || 2;
      state.oilCount = data.order.sesame_oil_count || 0;
      document.getElementById('btnSubmit').textContent = '追加加菜';
      document.getElementById('tableStatus').textContent = '就餐中';
      document.getElementById('dinerCount').textContent = state.dinerCount;
      document.getElementById('oilCount').textContent = state.oilCount;

      document.querySelectorAll('.broth-card').forEach(c => c.classList.remove('selected'));
      document.querySelector(`[data-broth="${state.broth}"]`)?.classList.add('selected');
      updateSecondBrothVisibility();
      updateSpicyUI();
      updateSecondBrothUI();
      updateSauceSubtotal();
      updateTotal(data.total);
    }
  } catch (e) {
    console.error('加载桌状态失败', e);
  }
}

async function loadMenu() {
  try {
    const res = await fetch('/api/menu');
    state.menu = await res.json();
    renderMenu();
  } catch (e) { console.error('加载菜单失败', e); }
}

function selectBroth(broth) {
  if (state.orderId) return;
  state.broth = broth;
  document.querySelectorAll('.broth-card').forEach(c => c.classList.remove('selected'));
  document.querySelector(`[data-broth="${broth}"]`)?.classList.add('selected');
  updateSecondBrothVisibility();
}

function updateSecondBrothVisibility() {
  document.getElementById('secondBrothRow').style.display =
    state.broth === 'both' ? 'flex' : 'none';
}

function selectSpicy(level) {
  if (state.orderId) return;
  state.spicyLevel = level;
  updateSpicyUI();
}

function updateSpicyUI() {
  document.querySelectorAll('.spicy-btn[data-level]').forEach(b => {
    b.classList.toggle('selected', b.dataset.level === state.spicyLevel);
  });
}

function selectSecondBroth(broth) {
  if (state.orderId) return;
  state.secondBroth = broth;
  updateSecondBrothUI();
}

function updateSecondBrothUI() {
  document.querySelectorAll('.spicy-btn[data-second]').forEach(b => {
    b.classList.toggle('selected', b.dataset.second === state.secondBroth);
  });
}

function changeDiners(delta) {
  if (state.orderId) return;
  state.dinerCount = Math.max(1, Math.min(12, state.dinerCount + delta));
  document.getElementById('dinerCount').textContent = state.dinerCount;
  updateSauceSubtotal();
}

function updateSauceSubtotal() {
  document.getElementById('sauceSubtotal').textContent = '¥' + (state.dinerCount * 5);
}

function changeOil(delta) {
  if (state.orderId) return;
  state.oilCount = Math.max(0, Math.min(20, state.oilCount + delta));
  document.getElementById('oilCount').textContent = state.oilCount;
}

function switchTab(tier) {
  state.currentTier = tier;
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelector(`[data-tier="${tier}"]`)?.classList.add('active');
  renderMenu();
}

function renderMenu() {
  const container = document.getElementById('menuGrid');
  const items = state.menu[state.currentTier] || [];
  const tierEmoji = { red: '🔴', yellow: '🟡', white: '⚪' };

  container.innerHTML = items.map(item => {
    const qty = state.cart[item.id]?.qty || 0;
    const hasImg = item.image_url && item.image_url.trim();
    const imgHTML = hasImg
      ? `<div class="dish-img-wrap"><img src="${escAttr(item.image_url)}" class="dish-img" onerror="this.style.display='none'" loading="lazy"></div>`
      : `<div class="dish-avatar ${item.price_tier}">${tierEmoji[item.price_tier]}</div>`;

    return `
      <div class="dish-card">
        ${imgHTML}
        <div class="dish-info">
          <div class="dish-name">${esc(item.name)}</div>
          <div class="dish-price">¥${item.price}</div>
        </div>
        <div class="dish-actions">
          <button class="btn-qty btn-minus" onclick="changeQty(${item.id}, -1)" ${qty === 0 ? 'disabled style="opacity:0.3"' : ''}>−</button>
          <span class="dish-qty">${qty}</span>
          <button class="btn-qty btn-plus" onclick="changeQty(${item.id}, 1)">+</button>
        </div>
      </div>
    `;
  }).join('');
}

function changeQty(menuItemId, delta) {
  let item = null;
  for (const tier of ['red', 'yellow', 'white']) {
    const found = state.menu[tier].find(i => i.id === menuItemId);
    if (found) { item = found; break; }
  }
  if (!item) return;

  if (!state.cart[menuItemId]) {
    state.cart[menuItemId] = { ...item, qty: 0 };
  }
  state.cart[menuItemId].qty += delta;
  if (state.cart[menuItemId].qty <= 0) delete state.cart[menuItemId];

  renderMenu();
  updateCartSummary();
}

function updateCartSummary() {
  let count = 0, total = 0;
  for (const id in state.cart) {
    const item = state.cart[id];
    count += item.qty;
    total += item.price * item.qty;
  }
  document.getElementById('cartCount').textContent = count + ' 份';
  document.getElementById('cartPrice').textContent = '¥' + total;
}

function updateTotal(amount) {
  document.getElementById('totalAmount').textContent = '¥' + amount;
}

function showCartDetail() {
  const list = document.getElementById('cartDetailList');
  const cartItems = Object.values(state.cart);
  if (cartItems.length === 0) {
    list.innerHTML = '<div style="text-align:center;color:#888;padding:20px;">还没有选菜哦～</div>';
  } else {
    list.innerHTML = cartItems.map(item => `
      <div class="cart-detail-item">
        <span class="dish-avatar ${item.price_tier}" style="width:36px;height:36px;font-size:18px;border-radius:8px;"></span>
        <span class="cart-detail-name">${esc(item.name)}</span>
        <span class="cart-detail-qty">×${item.qty}</span>
        <span class="cart-detail-price">¥${item.price * item.qty}</span>
      </div>
    `).join('');
  }
  document.getElementById('cartModal').classList.add('show');
}

function hideCartDetail() { document.getElementById('cartModal').classList.remove('show'); }
function closeCartModal(e) { if (e.target === e.currentTarget) hideCartDetail(); }

async function submitOrder() {
  const cartItems = Object.values(state.cart);
  if (cartItems.length === 0) { alert('请先选择菜品'); return; }

  const btn = document.getElementById('btnSubmit');
  btn.disabled = true;
  btn.textContent = '提交中...';

  try {
    if (state.orderId) {
      const res = await fetch(`/api/orders/${state.orderId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cartItems.map(i => ({ menu_item_id: i.id, quantity: i.qty })) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      state.cart = {};
      updateCartSummary();
      renderMenu();
      hideCartDetail();
      updateTotal(data.order.total);

      document.getElementById('successTitle').textContent = '加菜成功！';
      document.getElementById('successMsg').textContent = '老板已收到加菜请求。';
      document.getElementById('successModal').classList.add('show');
    } else {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table_id: state.tableId,
          hotpot_type: state.broth,
          spicy_level: state.spicyLevel,
          second_broth: state.broth === 'both' ? state.secondBroth : '',
          diner_count: state.dinerCount,
          sesame_oil_count: state.oilCount,
          items: cartItems.map(i => ({ menu_item_id: i.id, quantity: i.qty }))
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      state.orderId = data.order.id;
      state.cart = {};
      updateCartSummary();
      renderMenu();
      hideCartDetail();

      document.getElementById('btnSubmit').textContent = '追加加菜';
      document.getElementById('tableStatus').textContent = '就餐中';
      updateTotal(data.order.total);

      document.getElementById('successTitle').textContent = '下单成功！';
      document.getElementById('successMsg').textContent = '已通知老板，请稍候结账。';
      document.getElementById('successModal').classList.add('show');
    }
  } catch (e) {
    alert('提交失败：' + e.message);
  } finally {
    btn.disabled = false;
    if (state.orderId) btn.textContent = '追加加菜';
  }
}

function closeSuccess() {
  document.getElementById('successModal').classList.remove('show');
  loadTableState();
}

function esc(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

init();
