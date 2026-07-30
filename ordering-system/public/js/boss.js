let token = null;
let ws = null;
let orders = [];
let checkoutOrderId = null;
let audioCtx = null;
let audioReady = false;

function initAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    // iOS 要求 resume 必须在用户手势中调用
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    audioReady = true;
  } catch (e) { /* ignore */ }
}

async function bossLogin() {
  const password = document.getElementById('passwordInput').value;
  const errEl = document.getElementById('loginError');
  errEl.textContent = '';

  try {
    const res = await fetch('/api/auth/boss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    const data = await res.json();
    if (!res.ok) { errEl.textContent = data.error; return; }

    token = data.token;
    document.getElementById('loginOverlay').classList.add('hidden');
    document.getElementById('mainUI').style.display = 'block';

    // 预热音频（iOS/微信必须在用户手势中激活）
    initAudio();

    connectWS();
    await Promise.all([loadOrders(), loadRevenue()]);
  } catch (e) { errEl.textContent = '网络错误'; }
}

document.getElementById('passwordInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') bossLogin();
});

function connectWS() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${location.host}`);

  ws.onopen = () => { ws.send(JSON.stringify({ type: 'auth', token })); };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      switch (msg.type) {
        case 'auth_ok': break;
        case 'new_order': handleNewOrder(msg.order); break;
        case 'order_updated': handleOrderUpdate(msg.order); break;
        case 'order_completed': handleOrderCompleted(msg.table_id); break;
      }
    } catch (e) { /* ignore */ }
  };

  ws.onclose = () => { setTimeout(connectWS, 5000); };
}

function playAlert() {
  if (!audioReady || !audioCtx) return;
  try {
    // 确保 context 存活（长时间后台可能被挂起）
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.type = 'square'; gain.gain.value = 0.15;
    const now = audioCtx.currentTime;
    [0, 0.15, 0.3].forEach((t, i) => {
      osc.frequency.setValueAtTime(800 + i * 200, now + t);
      gain.gain.setValueAtTime(0.15, now + t);
      gain.gain.setValueAtTime(0, now + t + 0.1);
    });
    osc.start(now); osc.stop(now + 0.5);
  } catch (e) { /* ignore */ }
}

function flashAlertBanner() {
  const banner = document.getElementById('alertBanner');
  banner.classList.remove('flash');
  void banner.offsetWidth;
  banner.classList.add('flash');
  setTimeout(() => banner.classList.remove('flash'), 2000);
}

async function loadOrders() {
  try {
    const res = await fetch('/api/boss/orders', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    orders = await res.json();
    renderOrders();
  } catch (e) { console.error('加载订单失败', e); }
}

async function loadRevenue() {
  try {
    const res = await fetch('/api/boss/today-revenue', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    document.getElementById('todayRevenue').textContent = '¥' + data.revenue;
    document.getElementById('updateTime').textContent =
      '更新 ' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { /* ignore */ }
}

function handleNewOrder(order) {
  orders.push(order);
  orders.sort((a, b) => a.table_id - b.table_id);
  renderOrders();
  playAlert();
  flashAlertBanner();
  loadRevenue();
}

function handleOrderUpdate(updatedOrder) {
  const idx = orders.findIndex(o => o.id === updatedOrder.id);
  if (idx >= 0) {
    orders[idx] = updatedOrder;
  } else {
    orders.push(updatedOrder);
  }
  orders.sort((a, b) => a.table_id - b.table_id);
  renderOrders();
  playAlert();
  flashAlertBanner();
  loadRevenue();
}

function handleOrderCompleted(tableId) {
  orders = orders.filter(o => o.table_id !== tableId);
  renderOrders();
  loadRevenue();
}

function renderOrders() {
  const grid = document.getElementById('ordersGrid');

  if (orders.length === 0) {
    grid.innerHTML = '<div class="empty-state">暂无活跃订单，等待顾客扫码点餐...</div>';
    return;
  }

  grid.innerHTML = orders.map(order => buildOrderCard(order)).join('');
}

function buildOrderCard(order) {
  const groups = {};
  for (const item of order.items) {
    let tier;
    if (item.price === 15) tier = 'red';
    else if (item.price === 10) tier = 'yellow';
    else tier = 'white';
    if (!groups[tier]) groups[tier] = [];
    groups[tier].push(item);
  }

  const spicyNames = { '微辣': '微辣', '麻辣': '麻辣', '重辣': '重辣' };
  const secondNames = { '番茄': '番茄锅', '菌汤': '菌汤锅', '酸汤': '贵州酸汤锅' };
  const brothNames = { spicy: '重庆牛油锅底', both: '鸳鸯锅' };
  const brothEmoji = { spicy: '🌶️', both: '☯️' };

  let brothDetail = `<span class="broth-value">${brothEmoji[order.hotpot_type]} ${brothNames[order.hotpot_type]}</span>`;
  brothDetail += `<span class="broth-tag">${spicyNames[order.spicy_level] || order.spicy_level || '麻辣'}</span>`;
  if (order.hotpot_type === 'both' && order.second_broth) {
    brothDetail += `<span class="broth-tag">+ ${secondNames[order.second_broth] || order.second_broth}</span>`;
  }
  brothDetail += `<span class="diner-info">${order.diner_count || 1}人</span>`;
  if ((order.sesame_oil_count || 0) > 0) {
    brothDetail += `<span class="diner-info">香油 ×${order.sesame_oil_count}</span>`;
  }

  const statusBadge = order.status === 'served'
    ? '<span class="badge served">已上菜</span>'
    : '<span class="badge occupied">就餐中</span>';

  let dishHTML = '';
  const tierOrder = ['red', 'yellow', 'white'];
  const tierNames = { red: '红盘 15元', yellow: '黄盘 10元', white: '白盘 5元' };
  const tierEmoji = { red: '🔴', yellow: '🟡', white: '⚪' };

  for (const tier of tierOrder) {
    const tierItems = groups[tier];
    if (!tierItems || tierItems.length === 0) continue;
    dishHTML += `<div class="dish-group"><span class="dish-group-title ${tier}">${tierEmoji[tier]} ${tierNames[tier]}</span>`;
    for (const item of tierItems) {
      dishHTML += `<div class="dish-item"><span class="dish-item-name">${esc(item.name)}</span><span class="dish-item-qty">×${item.quantity}</span><span class="dish-item-subtotal">¥${item.price * item.quantity}</span></div>`;
    }
    dishHTML += '</div>';
  }

  const bd = order.breakdown || {};

  return `
    <div class="order-card" id="card-${order.id}">
      <div class="card-header">
        <span class="table-label"><span class="num">${order.table_id}</span> 号桌</span>
        ${statusBadge}
      </div>
      <div class="broth-info">
        <span class="broth-label">锅底</span>
        ${brothDetail}
      </div>
      <div class="card-body">
        ${dishHTML || '<div style="color:#666;font-size:13px;">暂无菜品</div>'}
      </div>
      <div class="card-cost-breakdown">
        <div class="cost-row"><span>锅底</span><span>¥${bd.brothPrice || 0}</span></div>
        <div class="cost-row"><span>小料 ${order.diner_count || 1}位 × ¥5</span><span>¥${bd.saucePrice || 0}</span></div>
        ${(bd.oilPrice || 0) > 0 ? `<div class="cost-row"><span>香油 ${order.sesame_oil_count || 0}罐 × ¥2</span><span>¥${bd.oilPrice}</span></div>` : ''}
        <div class="cost-row"><span>菜品合计</span><span>¥${bd.dishesTotal || 0}</span></div>
      </div>
      <div class="card-total">
        <span class="card-total-label">合计</span>
        <span class="card-total-amount">¥${order.total}</span>
      </div>
      <div class="card-actions">
        <button class="btn-serve" onclick="serveOrder(${order.id})">✅ 已上菜</button>
        <button class="btn-checkout" onclick="showCheckoutModal(${order.id})">💰 收款结账</button>
      </div>
    </div>
  `;
}

async function serveOrder(orderId) {
  try {
    await fetch(`/api/orders/${orderId}/serve`, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const order = orders.find(o => o.id === orderId);
    if (order) order.status = 'served';
    renderOrders();
  } catch (e) { alert('操作失败'); }
}

function showCheckoutModal(orderId) {
  const order = orders.find(o => o.id === orderId);
  if (!order) return;
  checkoutOrderId = orderId;
  document.getElementById('checkoutTableNum').textContent = order.table_id + ' 号桌';
  document.getElementById('checkoutTotalAmount').textContent = '¥' + order.total;
  document.getElementById('btnCheckoutConfirm').disabled = false;
  document.getElementById('btnCheckoutConfirm').textContent = '💰 已收款，清桌';
  document.getElementById('checkoutModal').classList.add('show');
}

function cancelCheckout() {
  checkoutOrderId = null;
  document.getElementById('checkoutModal').classList.remove('show');
}

async function confirmCheckout() {
  const btn = document.getElementById('btnCheckoutConfirm');
  btn.disabled = true;
  btn.textContent = '处理中...';

  try {
    const res = await fetch(`/api/orders/${checkoutOrderId}/checkout`, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    orders = orders.filter(o => o.id !== checkoutOrderId);
    checkoutOrderId = null;
    document.getElementById('checkoutModal').classList.remove('show');
    renderOrders();
    loadRevenue();
  } catch (e) {
    alert('操作失败: ' + e.message);
    btn.disabled = false;
    btn.textContent = '💰 已收款，清桌';
  }
}

function esc(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

setInterval(loadRevenue, 30000);
