# 设备巡检

用于查看设备台账、按名称或 IP 搜索设备，以及查看和提交巡检记录。提交后更新台账状态。自带模拟数据，供本地演示。

## 网页版

网页使用 TypeScript、JavaScript 和 Vite，后端使用 Node.js 和 SQLite。安装 Node.js 24 和 pnpm，在仓库根目录运行：

```bash
pnpm install
pnpm build
pnpm start
```

打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)。网页支持设备搜索、查看详情和提交巡检结果。

## 微信小程序

小程序使用 PHP 和 PDO SQLite 接口。两个版本各用独立的 SQLite 数据库。

1. 安装 PHP 8 并启用 `pdo_sqlite` 扩展。在项目根目录执行：

   ```bash
   php -S 127.0.0.1:8899 -t inspect-php inspect-php/router.php
   ```

2. 打开 [http://127.0.0.1:8899](http://127.0.0.1:8899) 检查后端。首次运行会自动建库并填入模拟数据。
3. 用微信开发者工具导入 `mp-device-check`，在本机模拟器中编译。若出现本地请求域名校验提示，仅在本机调试设置中调整。后端未连接时只显示模拟数据，不可提交记录。

## 小程序接口

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/devices.php` | 查询设备列表 |
| GET | `/api/device.php?code=DEMO-02` | 查询设备及巡检记录 |
| POST | `/api/record_add.php` | 保存巡检结果并更新设备状态 |

运行测试（需要 Node.js 18 或更新版本）：`node inspect-php/tests/smoke.cjs`。

许可证：[MIT](LICENSE)。
