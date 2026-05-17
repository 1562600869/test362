# 在线棋盘游戏平台

一个基于原生HTML+CSS+JS前端和Python标准库后端的在线棋盘游戏平台。

## 功能特性

### 棋类游戏
- **五子棋**：15×15棋盘，先连成五子获胜
- **黑白棋/翻转棋**：8×8棋盘，标准规则
- **跳棋**：8×8简化版，支持多跳吃子、王棋升变

### 对战模式
- **本地双人**：同一屏幕轮流对战
- **人机对战**：
  - 五子棋：基于位置评分的AI
  - 黑白棋：Minimax算法（深度2）+ Alpha-Beta剪枝
  - 跳棋：启发式评估AI
- **在线对战**：创建/加入房间，长轮询实时同步

### 系统功能
- **房间系统**：创建房间、加入房间、实时状态同步
- **观战功能**：第三方可观看正在进行的对局
- **对局记录**：自动保存对局，支持棋步序列重放
- **段位系统**：基于Elo评分（简化版），青铜→王者
- **排行榜**：按段位和胜率排名

## 技术架构

### 前端
- 原生HTML5 + CSS3 + JavaScript（ES6+）
- Canvas绘制棋盘和棋子
- 无需任何前端框架

### 后端
- Python 3.x 标准库（http.server, socketserver, json, threading）
- 无需安装任何第三方包
- 数据存储：JSON文件（users.json, games.json, game_moves.json）

## 启动方式

```bash
python3 server.py
```

然后在浏览器访问：http://localhost:8080

## 项目结构

```
├── server.py              # Python后端服务器
├── index.html             # 前端入口页面
├── static/
│   ├── css/style.css      # 样式文件
│   └── js/
│       ├── app.js         # 主应用逻辑
│       ├── gomoku.js      # 五子棋引擎
│       ├── othello.js     # 黑白棋引擎
│       ├── checkers.js    # 跳棋引擎
│       └── ai.js          # AI算法（Minimax + Alpha-Beta剪枝）
└── data/
    ├── users.json         # 用户数据
    ├── games.json         # 对局基本信息
    └── game_moves.json    # 棋步记录（独立存储）
```

## 重要说明

### 长轮询与部署限制

本平台使用**长轮询（Long Polling）**实现实时棋局同步，房间状态存储于**进程内存**中。

**⚠️ 部署限制：**
- ✅ 支持单进程部署（默认方式）
- ❌ 不支持多进程/多实例部署（如Gunicorn多worker、K8s多副本等）
- 🔄 如需多实例部署，需引入外部共享存储（如Redis）管理房间状态和长轮询队列

**原因：**
- `rooms` 字典存储于进程内存，多进程间无法共享
- `long_poll_queue` 长轮询队列同样是进程内结构
- 清理线程 `cleanup_thread` 仅在当前进程内运行

### 数据存储

棋步记录采用独立存储结构：
- **game_moves**：(id, game_id, move_num, row, col, player, created_at)
- 每次落子INSERT一条记录
- 重放时SELECT * FROM game_moves WHERE game_id=? ORDER BY move_num

### Minimax + Alpha-Beta剪枝

黑白棋AI使用Minimax算法深度2搜索，并通过Alpha-Beta剪枝优化：
- 最大化层：更新alpha，若alpha >= beta则剪枝（break）
- 最小化层：更新beta，若beta <= alpha则剪枝（break）
- 有效减少不必要的节点展开，提升搜索效率

## API接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/user | 创建/登录用户 |
| GET | /api/user?id=xxx | 获取用户信息 |
| POST | /api/room/create | 创建房间 |
| POST | /api/room/join | 加入房间 |
| POST | /api/room/leave | 离开房间 |
| POST | /api/move | 提交落子 |
| GET | /api/poll?room_id=xxx | 长轮询获取状态 |
| GET | /api/rooms | 获取房间列表 |
| GET | /api/games?user_id=xxx | 获取用户对局列表 |
| GET | /api/game?id=xxx | 获取对局详情 |
| GET | /api/leaderboard | 获取排行榜 |
