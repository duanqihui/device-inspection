# 设备巡检管理系统

一个用于厂区网络设备台账和巡检记录管理的全栈小项目：**前端 + 后端 + 数据库**都能跑起来，零第三方依赖。

写这个项目的出发点很实际——工厂里的交换机动辄几十台，靠 Excel 记台账容易漏、更新也不同步。这个系统把设备信息和巡检记录放进数据库，用网页做增删改查。

---

## 功能

- **设备台账**：新增、编辑、删除、列表展示
- **搜索与筛选**：按设备名称或 IP 模糊搜索，按状态筛选
- **状态统计**：顶部实时显示设备总数、在线、异常、离线四个数字
- **巡检记录**：查看某台设备的历史巡检记录，提交「正常 / 异常」结果
- **状态联动**：提交异常记录后，设备状态自动同步为异常

---

## 技术栈

| 层次 | 技术 | 说明 |
|---|---|---|
| 后端 | Node.js 原生 `node:http` | 不用 Express，自己写路由和静态文件服务 |
| 数据库 | Node.js 内置 `node:sqlite` | 不用装 MySQL，数据存在 `inspection.db` 文件里 |
| 前端 | 原生 HTML / CSS / JavaScript | 不用框架，用 `fetch` 调接口、手动渲染页面 |

**整个项目没有任何第三方依赖，不需要 `npm install`。**

---

## 运行

### 前提

需要 Node.js **24 或以上**（因为用了内置的 `node:sqlite` 模块）。

下载地址：https://nodejs.org/ ，选 LTS 版本安装即可。装完后在命令行执行 `node -v` 能看到版本号就说明成功了。

### 启动

```bash
# 进入项目目录
cd device-inspection

# 启动服务
node server.js
```

看到下面这行就说明启动成功：

```
服务已启动：http://localhost:3000
```

然后浏览器打开 **http://localhost:3000** 即可。

首次启动会自动建表并写入几条示例数据。

**想清空数据**：先按 `Ctrl+C` 停掉服务，再删掉项目根目录的 `inspection.db`，然后重新启动。
（Windows 上服务运行时文件被占用，直接删会提示 `Device or resource busy`）

> 想换端口：cmd 里用 `set PORT=8080 && node server.js`，
> PowerShell 里用 `$env:PORT=8080; node server.js`

服务默认只监听 `127.0.0.1`，也就是只有本机能访问。想让同一局域网的其他设备访问，
启动前设 `HOST=0.0.0.0`——但注意这个项目没有登录鉴权，别随便暴露出去。

---

## 接口文档

所有接口都在 `/api` 下，返回 JSON。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/stats` | 统计设备总数、在线、异常、离线 |
| GET | `/api/devices?keyword=&status=` | 设备列表，支持按名称/IP 搜索、按状态筛选 |
| GET | `/api/devices/:id` | 单台设备详情 |
| POST | `/api/devices` | 新增设备 |
| PUT | `/api/devices/:id` | 修改设备（`status` 必填） |
| DELETE | `/api/devices/:id` | 删除设备（连带删除其巡检记录） |
| GET | `/api/devices/:id/records` | 某台设备的巡检记录 |
| POST | `/api/devices/:id/records` | 提交一条巡检记录 |

POST / PUT 必须带 `Content-Type: application/json`。

**状态码约定：**

| 状态码 | 什么情况 |
|---|---|
| 200 | 查询、修改、删除成功 |
| 201 | 新增成功 |
| 400 | 参数不合法（缺字段、IP 格式错、状态不在白名单、请求体不是 JSON 对象） |
| 404 | 设备或接口不存在 |
| 413 | 请求体超过 100KB |
| 415 | 请求体不是 application/json |
| 500 | 服务端自身出错 |

**新增设备的请求体示例：**

```json
{
  "name": "一号厂房3楼南网1",
  "ip": "10.0.0.11",
  "model": "S5500V3-28PS-SI",
  "vlan": "3100",
  "location": "一号厂房3楼弱电间",
  "status": "online"
}
```

**提交巡检记录的请求体示例：**

```json
{
  "result": "abnormal",
  "note": "GE1/0/12 端口指示灯异常"
}
```

用命令行测试：

```bash
curl http://localhost:3000/api/devices
curl -X POST http://localhost:3000/api/devices -H "Content-Type: application/json" -d "{\"name\":\"测试\",\"ip\":\"10.0.0.99\"}"
```

---

## 目录结构

```
device-inspection/
├── server.js              入口：创建 HTTP 服务，分发请求，统一错误处理
├── src/
│   ├── api.js             接口层：路由表 + 每个接口的实现
│   ├── db.js              数据层：建表、初始数据
│   ├── errors.js          统一的 HttpError 类型，用来指定返回的状态码
│   └── static.js          静态文件服务：把 public 目录当网站根目录
├── public/
│   ├── index.html         页面结构
│   ├── style.css          样式
│   └── app.js             前端逻辑：调接口 + 渲染
├── test/
│   └── api.test.js        接口自动化测试
├── .gitignore
├── package.json
└── README.md
```

---

## 核心流程

以「新增一台设备」为例，一次完整请求是这样走的：

```
浏览器：填写表单点击保存
   ↓
app.js：fetch POST /api/devices，body 是 JSON
   ↓
server.js：收到请求，路径以 /api/ 开头 → 交给 handleApi
   ↓
api.js：路由表匹配到 POST + /api/devices → 调 createDevice
   ↓
api.js：校验参数 → 拼 SQL → 执行 INSERT
   ↓
db.js：node:sqlite 把数据写进 inspection.db
   ↓
api.js：返回 201 和新建的 id
   ↓
app.js：重新拉取列表，刷新页面
```

理解了这一条线，其他接口都是同一个套路。

---

## 用到的知识点

**后端**
- 创建 HTTP 服务、监听端口（`http.createServer`、`server.listen`）
- 路由：根据请求方法和路径分发到不同处理函数
- 读取请求体（`req.on('data')` 拼接 Buffer 再 `JSON.parse`）
- 返回 JSON 响应、设置状态码（200 / 201 / 400 / 404 / 500）
- 静态文件服务、Content-Type、路径穿越防护
- CORS 与 OPTIONS 预检请求

**数据库**
- 建表语句（`CREATE TABLE IF NOT EXISTS`）
- 增删改查（INSERT / SELECT / UPDATE / DELETE）
- 参数化查询（用 `?` 占位，避免 SQL 注入）
- WHERE 条件拼接、LIKE 模糊查询、ORDER BY 排序
- 聚合函数 COUNT / SUM + CASE WHEN 做条件统计

**前端**
- `fetch` 调用接口、Promise 与 async/await
- 事件监听：input、change、submit、click
- 事件委托：给父元素绑一个 click，统一处理表格里的按钮
- 用模板字符串渲染 HTML、`data-*` 属性传参数
- 表单校验、弹窗显示隐藏

---

## 做了哪些防御性处理

下面每一条都是**自测或代码评审时真的踩到坑**才补上的，不是照着清单抄的。

| 问题 | 处理方式 |
|---|---|
| 畸形 `Host` 头让 `new URL()` 抛错 | 解析放进 try 里返回 400。**不处理的话整个进程会崩，一条请求就能停服** |
| 请求体没有上限 | 限制 100KB，超出返回 413。注意不能立刻 `req.destroy()`，否则 socket 提前关闭、响应发不出去 |
| 请求体是 `null` / 数组 / 字符串 | 校验必须是 JSON 对象，否则 400。`JSON.parse('null')` 是合法 JSON，不拦就会在 `body.name` 处抛 TypeError 变成 500 |
| 非法 JSON 被当成服务器错误 | 返回 400 而不是 500 |
| `status` 可存任意字符串 | 白名单只允许 `online / abnormal / offline`，前端渲染也统一转义。**否则是存储型 XSS** |
| 前端 XSS | 所有动态内容经 `escapeHtml` 转义后才拼进 HTML |
| SQL 注入 | 全部用 `?` 参数化，不拼字符串 |
| 静态文件路径穿越 | 用 `path.relative` 判断是否越出 `public` 目录，越界返回 403（`startsWith` 是字符串前缀比较，不可靠） |
| SQLite 外键不生效 | 显式 `PRAGMA foreign_keys = ON`，否则 `ON DELETE CASCADE` 是空话 |
| 删光设备后重启会崩 | 原来用「设备数是否为 0」判断首次启动，用真实数据一删就重复插种子并撞外键。改为判断**数据库文件是否存在**，种子记录取真实自增 id 并包在事务里 |
| PUT 不传 `status` 把 offline 静默改回 online | 修改时 `status` 必填，不传返回 400 |
| PUT 与 DELETE 竞态返回假的「已更新」 | 去掉「先查存在再更新」的写法（中间 `await` 会让出事件循环），直接看 UPDATE 影响行数 |
| 查询不存在设备的记录返回 `200 []` | 改为 404 |
| 顶部统计和筛选口径不一致 | 在线 / 异常 / 离线分别计数，不再把 offline 算进「异常」 |
| 监听 `0.0.0.0` 且没有任何鉴权 | 默认只监听 `127.0.0.1` |
| 不校验 Content-Type | POST / PUT 必须是 `application/json`，否则 415（否则 text/plain 这类简单请求能绕过浏览器预检） |
| 搜索请求竞态 | 请求序号丢弃过期响应，加 300ms 防抖 |

## 自动化测试

```bash
npm test
```

21 个测试用例，覆盖 8 个接口的正常流程和边界情况：参数校验、413 超大请求体、
415 错误 Content-Type、畸形 Host 是否打崩进程、路径穿越、status 白名单、统计口径一致性等。

测试会自己起一个独立服务进程 + 临时数据库，跑完自动清理，**不会动你本地的 `inspection.db`**。

> 如果 `npm test` 在某些受限环境里报 `spawn EPERM`，可以直接执行
> `node test/api.test.js`，效果一样。

## 面试时可以怎么讲这个项目

**一句话版本：**

> 我用 Node.js 原生 http 模块写了一个设备巡检管理的全栈项目，后端提供 REST 接口，
> 用 SQLite 存设备台账和巡检记录，前端用原生 JS 调接口做增删改查，
> 整个项目没有用任何第三方框架和依赖。

**可能会被追问的问题：**

| 问题 | 回答思路 |
|---|---|
| 为什么不用 Express？ | 想搞明白 Express 帮我们封装了什么。自己写一遍才知道路由匹配、请求体解析、静态文件服务这些底层是怎么做的 |
| 为什么用 SQLite？ | 单文件数据库、零配置，适合小工具和个人项目。换成 MySQL 只需要改 `src/db.js` 的连接部分，接口层不用动 |
| 怎么防止 SQL 注入？ | 所有查询都用参数化，用 `?` 占位把参数交给数据库驱动处理，不自己拼字符串 |
| 前后端怎么联调？ | 后端返回 JSON，前端用 fetch 拿数据；开发时后端开了 CORS 头，方便单独调试前端 |
| 做过哪些校验？ | 后端校验必填项（名称、IP），返回 400 和提示信息；前端表单用 required 做第一道拦截 |
| 有什么可以优化的？ | 加登录鉴权和分页；把渲染改成虚拟列表；补单元测试；加设备导入导出 |

---

## 可以继续做的事

1. **加登录功能**：简单会话或 JWT，理解鉴权是怎么做的
2. **加分页**：现在是一次性返回全部，数据多了需要 `LIMIT / OFFSET`
3. **换成 MySQL**：改 `src/db.js`，体会不同数据库驱动的差别
4. **改用 Express 重写一遍**：对比一下框架替你做了哪些事
5. **加导出功能**：把设备列表导成 CSV
6. **写测试**：用 Node 内置的 `node:test` 测接口

---

## License

MIT
