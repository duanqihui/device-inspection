# 设备巡检管理系统

自己写着练手的一个小项目，用来管厂里的网络设备台账和巡检记录。

## 为什么做这个

之前设备信息都记在 Excel 里，几十台交换机分散在各个楼层，谁改了哪个口、上次巡检是什么时候，经常对不上，换人接手就得重新摸一遍。就想试试能不能做成一个小系统。

现在能跑起来了，但还很粗糙，下面列了没做完的地方。

## 功能

- 设备增删改查
- 按设备名称或 IP 搜索
- 按状态筛选（在线 / 异常 / 离线）
- 点进去看某台设备的历史巡检记录，可以提交"正常"或"异常"
- 提交异常之后，设备状态会跟着变

## 技术栈

- 后端：Node.js 自带的 `http` 模块，没用 Express
- 数据库：Node 24 自带的 `node:sqlite`
- 前端：原生 HTML / CSS / JavaScript，用 `fetch` 调接口

没用第三方依赖，所以装了 Node 就能直接跑，不用 `npm install`。

## 怎么跑

需要 Node.js 24 或以上（因为用了内置的 sqlite 模块）。

```bash
node server.js
```

然后浏览器打开 http://127.0.0.1:3000

第一次启动会自动建表，写几条示例数据进去。如果想清空，先把服务停掉（Ctrl+C），再删掉目录里的 `inspection.db`，重新启动就行。Windows 上服务没停是删不掉的，会提示文件被占用。

想换端口的话：cmd 里 `set PORT=8080 && node server.js`，PowerShell 里 `$env:PORT=8080; node server.js`。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/stats` | 设备总数、在线、异常、离线各有多少 |
| GET | `/api/devices?keyword=&status=` | 设备列表，支持搜索和筛选 |
| GET | `/api/devices/:id` | 单台设备 |
| POST | `/api/devices` | 新增设备 |
| PUT | `/api/devices/:id` | 修改设备 |
| DELETE | `/api/devices/:id` | 删除设备 |
| GET | `/api/devices/:id/records` | 这台设备的巡检记录 |
| POST | `/api/devices/:id/records` | 提交一条巡检记录 |

POST 和 PUT 要带 `Content-Type: application/json`。

用命令行试一下：

```bash
curl http://127.0.0.1:3000/api/devices
curl -X POST http://127.0.0.1:3000/api/devices -H "Content-Type: application/json" -d "{\"name\":\"测试\",\"ip\":\"10.0.0.99\"}"
```

## 目录结构

```
server.js          入口，起 http 服务，分发请求
src/api.js         接口都在这，路由 + 每个接口的实现
src/db.js          建表和初始数据
src/static.js      把 public 目录当网站根目录
src/errors.js      自己定义的一个错误类型，用来带状态码
public/            前端页面
test/api.test.js   接口测试
```

## 写的时候踩的坑

记几个印象比较深的，都是自己测出来才发现的：

- `new URL()` 一开始我写在 try 外面了，结果发一个乱七八糟的 Host 头，整个进程直接崩掉，一条请求就能让服务停掉。
- `status` 字段当时没做限制，随便填什么都往库里存，前端又直接把它拼进页面，能塞进去一段 HTML。
- 初始化示例数据的时候 id 写死成 1 和 2 了，后来把设备全删光再重启，就撞外键约束起不来。改成取真实的插入 id。
- 请求体大小没限制，一开始别人发多大的数据都照单全收。
- 发超大请求体的时候我第一版直接 `req.destroy()`，结果响应发不出去，浏览器只收到个 100。后来改成只停止往内存里堆数据，不关连接。

## 还没做完 / 已知问题

- 没有登录，谁都能改数据
- 列表没做分页，设备多了估计会慢
- 没有导出功能，想要 CSV 得自己去库里导
- 前端样式是自己手写的，比较糙，手机上看表格会挤
- 测试只覆盖了主要流程和一部分异常情况，肯定还有没测到的地方
- 代码里注释写了不少，但分层其实还能再清楚一点

## 下一步想做的

- 加分页，顺便把接口改成能返回总数
- 试着加个简单的登录
- 导出 CSV
- 用 Express 重写一遍，对比一下框架到底帮我做了什么

## 说明

代码是自己写的，卡住的时候会用 AI 帮忙看报错、解释不认识的东西。

## License

MIT
