# 设备巡检管理系统

用 Node.js 写的一个小项目，管厂里的网络设备台账和巡检记录。

本来是练手做的，功能还比较简单，但已经能跑起来用了。

## 为什么做这个

厂里的网络设备信息之前都记在 Excel 里，几十台交换机分散在各个楼层，谁改了哪个口、上次巡检是什么时候，经常对不上。换人接手还得重新摸一遍。

## 能干什么

- 设备增删改查
- 按名称或者 IP 搜索
- 按状态筛选（在线 / 异常 / 离线）
- 看每台设备的历史巡检记录，提交"正常"或"异常"
- 提交异常之后设备状态会跟着变

## 用了什么

- Node.js 自带的 `http` 模块，没用 Express
- `node:sqlite`（Node 24 自带的）
- 前端就是原生 HTML / CSS / JavaScript

没装其他依赖，所以不用 `npm install`。

## 怎么跑

需要 Node 24 以上。

```bash
node server.js
```

然后浏览器打开 http://127.0.0.1:3000

第一次启动会自动建表，加几条示例数据。要清空就先把服务停掉（Ctrl+C），删掉 `inspection.db`，再重新启动。Windows 上服务开着的时候这个文件删不掉。

## 接口

都挂在 `/api` 下面：

```
GET    /api/stats                      统计
GET    /api/devices                    列表，可以带 ?keyword= 和 ?status=
GET    /api/devices/:id                单台设备
POST   /api/devices                    新增
PUT    /api/devices/:id                修改
DELETE /api/devices/:id                删除
GET    /api/devices/:id/records        巡检记录
POST   /api/devices/:id/records        提交巡检记录
```

POST 和 PUT 要带 `Content-Type: application/json`。

## 文件都在哪

```
server.js          起服务，分发请求
src/api.js         接口都写在这里
src/db.js          建表、插示例数据
src/static.js      返回前端文件
src/errors.js      一个自己写的错误类型
public/            前端页面
test/api.test.js   接口测试
```

## 还没做完

- 没有登录，谁都能改数据
- 列表没分页，设备多了估计会慢
- 不能导出，想要表格得自己去库里查
- 样式挺糙的，手机上表格会挤
- 测试只写了一部分，有些情况还没覆盖
- 代码结构还能再理顺一点

## 之后想加

- 分页
- 登录
- 导出 CSV

## 说明

代码是自己写的，有些地方卡住了会用 AI 帮忙看报错。

## License

MIT
