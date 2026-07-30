# 夜市地摊火锅点餐系统

三端点餐系统：顾客手机自助点餐 / 老板实时看板 / 后台菜品管理。

## 技术栈

- 后端：Node.js + Express + SQLite (`better-sqlite3`) + WebSocket (`ws`)
- 前端：原生 HTML + CSS + JS（无框架）
- 部署：pm2 守护进程，端口 3000

## 快速开始（Ubuntu 服务器从零部署）

### 1. 安装 Node.js

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # 推荐使用 Node.js 20 LTS
```

### 2. 上传项目到服务器

```bash
# 在本地打包
tar -czf hotpot.tar.gz food_ordering_system/

# 上传到服务器
scp hotpot.tar.gz user@your-server-ip:/home/user/

# 在服务器解压
cd /home/user
tar -xzf hotpot.tar.gz
cd food_ordering_system
```

### 3. 安装依赖 & 初始化数据库

```bash
npm ci             # better-sqlite3 优先使用预编译包
npm run seed       # 填充默认菜品和15张桌子
```

### 4. 安装 pm2 并启动

```bash
sudo npm install -g pm2
pm2 start server.js --name hotpot
pm2 save
pm2 startup    # 开机自启（按提示执行输出的命令）
```

### 5. 检查运行

```bash
pm2 status
curl http://localhost:3000
```

### 6. 防火墙开放端口

```bash
# Ubuntu ufw
sudo ufw allow 3000/tcp

# 云服务器安全组也需要放行 3000 端口
```

## 访问地址

| 端 | 地址 | 说明 |
|----|------|------|
| 顾客点餐 | `http://服务器IP:3000/table/1` ~ `/table/15` | 1~15 号桌扫码点餐 |
| 老板看板 | `http://服务器IP:3000/boss.html` | 演示密码 `1234` |
| 管理后台 | `http://服务器IP:3000/admin.html` | 演示密码 `admin888` |
| 首页导航 | `http://服务器IP:3000/` | 三端入口 |

> 安全提示：演示密码只适合本地或受控网络测试。部署到公网前，必须完成根目录 README 中列出的鉴权、限流和会话安全改造。

## 使用流程

1. **顾客**打开 `http://IP:3000/table/桌号` → 选锅底 → 选菜品 → 确认下单
2. **老板**打开 `http://IP:3000/boss.html` 登录 → 实时看到新订单（声音+闪烁提醒） → 上菜后点"已上菜" → 顾客吃完点"结账清桌"
3. **顾客加菜**：同一桌再次选菜 → 点"追加加菜" → 老板端看到新批次菜品
4. **管理员**打开 `http://IP:3000/admin.html` 登录 → 管理菜品、查看营业额

## 菜品价格档位

| 档位 | 颜色 | 价格 | 初始菜品 |
|------|------|------|----------|
| 红盘 | 🔴 | 15元 | 肥牛、羔羊肉、猪五花、虾滑 |
| 黄盘 | 🟡 | 10元 | 豆腐、金针菇、宽粉、午餐肉 |
| 白盘 | ⚪ | 5元 | 生菜、菠菜、豆芽、香菜 |

## pm2 常用命令

```bash
pm2 status          # 查看状态
pm2 logs hotpot     # 查看日志
pm2 restart hotpot  # 重启
pm2 stop hotpot     # 停止
pm2 delete hotpot   # 删除
```

## 目录结构

```
food_ordering_system/
├── server.js          # 主入口（Express + WebSocket）
├── db.js              # SQLite 初始化
├── seed.js            # 种子数据
├── package.json
├── data/              # SQLite 数据库文件（自动生成）
└── public/
    ├── index.html     # 首页导航
    ├── customer.html  # 顾客点餐（移动端适配）
    ├── boss.html      # 老板看板（响应式）
    ├── admin.html     # 管理后台
    ├── css/
    │   ├── customer.css
    │   ├── boss.css
    │   └── admin.css
    └── js/
        ├── customer.js
        ├── boss.js
        └── admin.js
```
