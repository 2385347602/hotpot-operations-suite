const { initDB } = require('./db');

const menuData = [
  // 红盘 15元（34个）
  { name: '脆爽贡菜鲜肉丸', price_tier: 'red', price: 15 },
  { name: '手切麻辣牛肉', price_tier: 'red', price: 15 },
  { name: '卤肥肠', price_tier: 'red', price: 15 },
  { name: '肥牛卷', price_tier: 'red', price: 15 },
  { name: '黑鱼片', price_tier: 'red', price: 15 },
  { name: '麻辣手打鲜肉丸', price_tier: 'red', price: 15 },
  { name: '手切滑滑嫩牛肉', price_tier: 'red', price: 15 },
  { name: '卤鸡手', price_tier: 'red', price: 15 },
  { name: '羊肉卷', price_tier: 'red', price: 15 },
  { name: '墨鱼丸', price_tier: 'red', price: 15 },
  { name: '原味手打鲜肉丸', price_tier: 'red', price: 15 },
  { name: '手切吊龙', price_tier: 'red', price: 15 },
  { name: '卤鸡翅尖', price_tier: 'red', price: 15 },
  { name: '鲜鸭血', price_tier: 'red', price: 15 },
  { name: '牛蛙', price_tier: 'red', price: 15 },
  { name: '香菇手打鲜肉丸', price_tier: 'red', price: 15 },
  { name: '手切大刀腰片', price_tier: 'red', price: 15 },
  { name: '鲜鸭板肠', price_tier: 'red', price: 15 },
  { name: '鲜猪脑花', price_tier: 'red', price: 15 },
  { name: '胸口油', price_tier: 'red', price: 15 },
  { name: '千层肚', price_tier: 'red', price: 15 },
  { name: '手工猪肝花', price_tier: 'red', price: 15 },
  { name: '鲜鸭舌', price_tier: 'red', price: 15 },
  { name: '鲜鸭肉', price_tier: 'red', price: 15 },
  { name: '鲜大虾', price_tier: 'red', price: 15 },
  { name: '黄喉', price_tier: 'red', price: 15 },
  { name: '黑旋风毛肚', price_tier: 'red', price: 15 },
  { name: '鹌鹑蛋', price_tier: 'red', price: 15 },
  { name: '广味香肠', price_tier: 'red', price: 15 },
  { name: '涮肚片', price_tier: 'red', price: 15 },
  { name: '火箭鱿鱼', price_tier: 'red', price: 15 },
  { name: '安井鱼籽福袋', price_tier: 'red', price: 15 },
  { name: '肥肠节子', price_tier: 'red', price: 15 },
  { name: '大颗粒虾滑', price_tier: 'red', price: 15 },

  // 黄盘 10元（26个）
  { name: '安井撒尿牛丸', price_tier: 'yellow', price: 10 },
  { name: '干豆腐皮', price_tier: 'yellow', price: 10 },
  { name: '海带结', price_tier: 'yellow', price: 10 },
  { name: '贡菜', price_tier: 'yellow', price: 10 },
  { name: '山药', price_tier: 'yellow', price: 10 },
  { name: '安井虾饺', price_tier: 'yellow', price: 10 },
  { name: '安井蟹棒', price_tier: 'yellow', price: 10 },
  { name: '海带苗', price_tier: 'yellow', price: 10 },
  { name: '川宽粉', price_tier: 'yellow', price: 10 },
  { name: '罗汉笋', price_tier: 'yellow', price: 10 },
  { name: '安井鱼丸', price_tier: 'yellow', price: 10 },
  { name: '山城小酥肉', price_tier: 'yellow', price: 10 },
  { name: '冻豆腐', price_tier: 'yellow', price: 10 },
  { name: '水晶粉', price_tier: 'yellow', price: 10 },
  { name: '老豆腐', price_tier: 'yellow', price: 10 },
  { name: '安井鱼豆腐', price_tier: 'yellow', price: 10 },
  { name: '青水笋尖', price_tier: 'yellow', price: 10 },
  { name: '裙带菜', price_tier: 'yellow', price: 10 },
  { name: '虫草花', price_tier: 'yellow', price: 10 },
  { name: '鸡蛋干', price_tier: 'yellow', price: 10 },
  { name: '安井蟹籽包', price_tier: 'yellow', price: 10 },
  { name: '午餐肉', price_tier: 'yellow', price: 10 },
  { name: '响铃卷', price_tier: 'yellow', price: 10 },
  { name: '鞭炮笋', price_tier: 'yellow', price: 10 },
  { name: '玉米', price_tier: 'yellow', price: 10 },
  { name: '安井V型蟹肉', price_tier: 'yellow', price: 10 },

  // 白盘 5元（30个）
  { name: '木耳', price_tier: 'white', price: 5 },
  { name: '素毛肚', price_tier: 'white', price: 5 },
  { name: '豆泡', price_tier: 'white', price: 5 },
  { name: '方便面', price_tier: 'white', price: 5 },
  { name: '龙口粉丝', price_tier: 'white', price: 5 },
  { name: '金针菇', price_tier: 'white', price: 5 },
  { name: '魔芋丝', price_tier: 'white', price: 5 },
  { name: '圆生菜', price_tier: 'white', price: 5 },
  { name: '娃娃菜', price_tier: 'white', price: 5 },
  { name: '土豆片', price_tier: 'white', price: 5 },
  { name: '香菇', price_tier: 'white', price: 5 },
  { name: '腐竹', price_tier: 'white', price: 5 },
  { name: '油麦菜', price_tier: 'white', price: 5 },
  { name: '圆白菜', price_tier: 'white', price: 5 },
  { name: '南瓜', price_tier: 'white', price: 5 },
  { name: '平菇', price_tier: 'white', price: 5 },
  { name: '油豆皮', price_tier: 'white', price: 5 },
  { name: '香菜', price_tier: 'white', price: 5 },
  { name: '大白菜', price_tier: 'white', price: 5 },
  { name: '刀削面', price_tier: 'white', price: 5 },
  { name: '茼蒿', price_tier: 'white', price: 5 },
  { name: '黄豆芽', price_tier: 'white', price: 5 },
  { name: '冬瓜', price_tier: 'white', price: 5 },
  { name: '茼蒿杆', price_tier: 'white', price: 5 },
  { name: '东北酸菜', price_tier: 'white', price: 5 },
  { name: '藕片', price_tier: 'white', price: 5 },
  { name: '地瓜片', price_tier: 'white', price: 5 },
  { name: '菠菜', price_tier: 'white', price: 5 },
  { name: '白萝卜', price_tier: 'white', price: 5 },
  { name: '一米土豆丝', price_tier: 'white', price: 5 },
];

function seed() {
  const db = initDB();

  db.exec('DELETE FROM menu_items');

  const insert = db.prepare('INSERT INTO menu_items (name, price_tier, price) VALUES (?, ?, ?)');
  for (const item of menuData) {
    insert.run(item.name, item.price_tier, item.price);
  }

  console.log(`已填充 ${menuData.length} 个菜品`);
}

try {
  seed();
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
