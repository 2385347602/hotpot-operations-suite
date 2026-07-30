const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const { getDB, initDB } = require('./db');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(require('compression')());
app.use(express.json());

const path = require('path');
app.get('/table/:id', (req, res) => {
  const tableId = parseInt(req.params.id);
  if (tableId < 1 || tableId > 15) return res.status(404).send('桌号无效（1~15）');
  res.sendFile(path.join(__dirname, 'public', 'customer.html'));
});

app.get('/boss', (req, res) => res.sendFile(path.join(__dirname, 'public', 'boss.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

app.use(express.static('public'));

const sessions = new Map();
const bossClients = new Set();

let db;

// ---------- 计价 ----------
const BROTH_PRICE = 28;
const YUANYANG_EXTRA = 10;
const SAUCE_PRICE = 5;
const SESAME_OIL_PRICE = 2;

function calcBreakdown(order, items) {
  const dishesTotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const brothPrice = order.hotpot_type === 'both' ? BROTH_PRICE + YUANYANG_EXTRA : BROTH_PRICE;
  const saucePrice = (order.diner_count || 1) * SAUCE_PRICE;
  const oilPrice = (order.sesame_oil_count || 0) * SESAME_OIL_PRICE;
  const potBase = brothPrice + saucePrice + oilPrice;
  const total = potBase + dishesTotal;
  return { brothPrice, saucePrice, oilPrice, potBase, dishesTotal, total };
}

// ---------- WebSocket ----------
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.role = null;

  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data);
      if (msg.type === 'auth' && msg.token) {
        const session = sessions.get(msg.token);
        if (session && session.role === 'boss') {
          ws.role = 'boss';
          bossClients.add(ws);
          ws.send(JSON.stringify({ type: 'auth_ok' }));
        } else {
          ws.send(JSON.stringify({ type: 'auth_fail' }));
        }
      }
    } catch (e) { /* ignore */ }
  });

  ws.on('close', () => { bossClients.delete(ws); });
});

const interval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);
wss.on('close', () => clearInterval(interval));

function broadcastToBoss(data) {
  const payload = JSON.stringify(data);
  for (const client of bossClients) {
    if (client.readyState === 1) client.send(payload);
  }
}

// ---------- 鉴权 ----------
function auth(role) {
  return (req, res, next) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const session = sessions.get(token);
    if (!session || session.role !== role) {
      return res.status(401).json({ error: '未授权' });
    }
    next();
  };
}

// ---------- 认证 ----------
app.post('/api/auth/boss', (req, res) => {
  const { password } = req.body;
  if (password !== '1234') return res.status(401).json({ error: '密码错误' });
  const token = 'boss_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  sessions.set(token, { role: 'boss', createdAt: Date.now() });
  res.json({ token });
});

app.post('/api/auth/admin', (req, res) => {
  const { password } = req.body;
  if (password !== 'admin888') return res.status(401).json({ error: '密码错误' });
  const token = 'admin_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  sessions.set(token, { role: 'admin', createdAt: Date.now() });
  res.json({ token });
});

// ---------- 配置 ----------
app.get('/api/config', (req, res) => {
  const rows = db.prepare('SELECT key, value FROM config').all();
  const config = {};
  for (const row of rows) config[row.key] = row.value;
  res.json(config);
});

app.put('/api/admin/config', auth('admin'), (req, res) => {
  const { wechat_qr, alipay_qr } = req.body;
  const upsert = db.prepare('INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  if (wechat_qr !== undefined) upsert.run('wechat_qr', wechat_qr);
  if (alipay_qr !== undefined) upsert.run('alipay_qr', alipay_qr);
  res.json({ success: true });
});

// ---------- 菜单 ----------
app.get('/api/menu', (req, res) => {
  const items = db.prepare('SELECT * FROM menu_items WHERE available = 1 ORDER BY price DESC, id').all();
  const grouped = { red: [], yellow: [], white: [] };
  for (const item of items) grouped[item.price_tier].push(item);
  res.json(grouped);
});

app.get('/api/menu/all', auth('admin'), (req, res) => {
  const items = db.prepare('SELECT * FROM menu_items ORDER BY price DESC, id').all();
  const grouped = { red: [], yellow: [], white: [] };
  for (const item of items) grouped[item.price_tier].push(item);
  res.json(grouped);
});

// ---------- 桌状态 ----------
app.get('/api/table/:id', (req, res) => {
  const tableId = parseInt(req.params.id);
  if (tableId < 1 || tableId > 15) return res.status(400).json({ error: '无效桌号' });

  const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(tableId);
  if (!table) return res.status(404).json({ error: '桌号不存在' });

  const order = db.prepare("SELECT * FROM orders WHERE table_id = ? AND status != 'completed'").get(tableId);
  if (!order) {
    return res.json({ table, order: null, items: [], breakdown: null, total: 0 });
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY batch, id').all(order.id);
  const breakdown = calcBreakdown(order, items);
  res.json({ table, order, items, breakdown, total: breakdown.total });
});

// ---------- 下单（直接推老板端）----------
app.post('/api/orders', (req, res) => {
  const { table_id, hotpot_type, spicy_level, second_broth, items, diner_count, sesame_oil_count } = req.body;

  if (!table_id || !hotpot_type || !items || items.length === 0) {
    return res.status(400).json({ error: '缺少必填字段' });
  }
  if (!['spicy', 'both'].includes(hotpot_type)) {
    return res.status(400).json({ error: '无效锅底类型' });
  }

  const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(table_id);
  if (!table) return res.status(404).json({ error: '桌号不存在' });

  const active = db.prepare("SELECT id FROM orders WHERE table_id = ? AND status != 'completed'").get(table_id);
  if (active) return res.status(400).json({ error: '该桌已有活跃订单，请使用加菜功能' });

  const diners = diner_count || 1;
  const oils = sesame_oil_count || 0;
  const slevel = spicy_level || '麻辣';
  const sbroth = second_broth || '';

  const createOrder = db.transaction(() => {
    const result = db.prepare(
      'INSERT INTO orders (table_id, hotpot_type, spicy_level, second_broth, diner_count, sesame_oil_count) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(table_id, hotpot_type, slevel, sbroth, diners, oils);
    const orderId = result.lastInsertRowid;

    const insertItem = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, quantity, price, batch) VALUES (?, ?, ?, ?, ?, 1)');
    for (const item of items) {
      const menuItem = db.prepare('SELECT * FROM menu_items WHERE id = ? AND available = 1').get(item.menu_item_id);
      if (!menuItem) throw new Error(`菜品 ${item.menu_item_id} 不存在或已售罄`);
      insertItem.run(orderId, item.menu_item_id, menuItem.name, item.quantity, menuItem.price);
    }

    db.prepare("UPDATE tables SET status = ?, started_at = datetime('now','localtime') WHERE id = ?").run('occupied', table_id);
    return orderId;
  });

  try {
    const orderId = createOrder();
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
    const breakdown = calcBreakdown(order, orderItems);
    const orderData = { ...order, items: orderItems, breakdown, total: breakdown.total };

    // 直接推送给老板端
    broadcastToBoss({ type: 'new_order', order: orderData });

    res.json({ order: orderData });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---------- 加菜 ----------
app.post('/api/orders/:id/items', (req, res) => {
  const orderId = parseInt(req.params.id);
  const { items } = req.body;

  if (!items || items.length === 0) return res.status(400).json({ error: '缺少菜品' });

  const order = db.prepare("SELECT * FROM orders WHERE id = ? AND status IN ('active','served')").get(orderId);
  if (!order) return res.status(404).json({ error: '订单不存在或已结账' });

  const addItems = db.transaction(() => {
    const nextBatch = order.batch_count + 1;
    db.prepare('UPDATE orders SET batch_count = ? WHERE id = ?').run(nextBatch, orderId);

    const insertItem = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, quantity, price, batch) VALUES (?, ?, ?, ?, ?, ?)');
    for (const item of items) {
      const menuItem = db.prepare('SELECT * FROM menu_items WHERE id = ? AND available = 1').get(item.menu_item_id);
      if (!menuItem) throw new Error(`菜品 ${item.menu_item_id} 不存在或已售罄`);
      insertItem.run(orderId, item.menu_item_id, menuItem.name, item.quantity, menuItem.price, nextBatch);
    }
  });

  try {
    addItems();
    const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY batch, id').all(orderId);
    const breakdown = calcBreakdown(updatedOrder, orderItems);

    const orderData = { ...updatedOrder, items: orderItems, breakdown, total: breakdown.total };
    broadcastToBoss({ type: 'order_updated', order: orderData });
    res.json({ order: orderData });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// 标记已上菜
app.put('/api/orders/:id/serve', auth('boss'), (req, res) => {
  const orderId = parseInt(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run('served', orderId);
  res.json({ success: true });
});

// 结账清桌
app.put('/api/orders/:id/checkout', auth('boss'), (req, res) => {
  const orderId = parseInt(req.params.id);
  const order = db.prepare("SELECT * FROM orders WHERE id = ? AND status != 'completed'").get(orderId);
  if (!order) return res.status(404).json({ error: '订单不存在' });

  db.transaction(() => {
    db.prepare("UPDATE orders SET status = ?, completed_at = datetime('now','localtime') WHERE id = ?").run('completed', orderId);
    db.prepare('UPDATE tables SET status = ?, started_at = NULL WHERE id = ?').run('free', order.table_id);
  })();

  broadcastToBoss({ type: 'order_completed', table_id: order.table_id, order_id: orderId });
  res.json({ success: true });
});

// ---------- 老板端 ----------
app.get('/api/boss/orders', auth('boss'), (req, res) => {
  const orders = db.prepare("SELECT * FROM orders WHERE status != 'completed' ORDER BY table_id").all();

  const result = [];
  for (const order of orders) {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY batch, id').all(order.id);
    const breakdown = calcBreakdown(order, items);
    result.push({ ...order, items, breakdown, total: breakdown.total });
  }

  res.json(result);
});

app.get('/api/boss/today-revenue', auth('boss'), (req, res) => {
  const row = db.prepare(`
    SELECT COALESCE(SUM(oi.price * oi.quantity), 0) as revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status = 'completed'
    AND date(o.completed_at) = date('now','localtime')
  `).get();
  res.json({ revenue: row ? row.revenue : 0 });
});

// ---------- 管理端 ----------
app.post('/api/admin/menu', auth('admin'), (req, res) => {
  const { name, price_tier, price, image_url } = req.body;
  if (!name || !price_tier || !price) return res.status(400).json({ error: '缺少字段' });
  if (!['red', 'yellow', 'white'].includes(price_tier)) return res.status(400).json({ error: '无效价格档位' });

  const result = db.prepare('INSERT INTO menu_items (name, price_tier, price, image_url) VALUES (?, ?, ?, ?)').run(name, price_tier, price, image_url || '');
  res.json({ id: result.lastInsertRowid });
});

app.put('/api/admin/menu/:id', auth('admin'), (req, res) => {
  const { name, price_tier, price, image_url } = req.body;
  const id = parseInt(req.params.id);

  const item = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
  if (!item) return res.status(404).json({ error: '菜品不存在' });

  db.prepare('UPDATE menu_items SET name = ?, price_tier = ?, price = ?, image_url = ? WHERE id = ?')
    .run(name || item.name, price_tier || item.price_tier, price || item.price, image_url !== undefined ? image_url : item.image_url, id);
  res.json({ success: true });
});

app.put('/api/admin/menu/:id/toggle', auth('admin'), (req, res) => {
  const id = parseInt(req.params.id);
  const item = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
  if (!item) return res.status(404).json({ error: '菜品不存在' });

  db.prepare('UPDATE menu_items SET available = ? WHERE id = ?').run(item.available ? 0 : 1, id);
  res.json({ available: item.available ? 0 : 1 });
});

app.delete('/api/admin/menu/:id', auth('admin'), (req, res) => {
  const id = parseInt(req.params.id);
  db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
  res.json({ success: true });
});

app.get('/api/admin/revenue', auth('admin'), (req, res) => {
  const today = db.prepare(`
    SELECT COALESCE(SUM(oi.price * oi.quantity), 0) as revenue, COUNT(DISTINCT o.id) as order_count
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status = 'completed'
    AND date(o.completed_at) = date('now','localtime')
  `).get();

  const history = db.prepare(`
    SELECT date(o.completed_at) as date,
           COALESCE(SUM(oi.price * oi.quantity), 0) as revenue,
           COUNT(DISTINCT o.id) as order_count
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status = 'completed'
    GROUP BY date(o.completed_at)
    ORDER BY date(o.completed_at) DESC
    LIMIT 30
  `).all();

  res.json({ today: today || { revenue: 0, order_count: 0 }, history });
});

// ---------- 启动 ----------
function start() {
  db = initDB();

  const PORT = process.env.PORT || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`火锅点餐系统已启动: http://0.0.0.0:${PORT}`);
    console.log(`顾客端: http://0.0.0.0:${PORT}/table/1`);
    console.log(`老板端: http://0.0.0.0:${PORT}/boss.html`);
    console.log(`管理端: http://0.0.0.0:${PORT}/admin.html`);
  });
}

try {
  start();
} catch (e) {
  console.error('启动失败:', e);
  process.exit(1);
}
