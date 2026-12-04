<?php
/** 打开 http://127.0.0.1:8899 看设备和记录，用于检查本地 PHP 服务。 */

require __DIR__ . '/config.php';

$pdo = db();

$devices = $pdo->query('SELECT * FROM devices ORDER BY code ASC')->fetchAll();

$records = $pdo->query(
    'SELECT r.*, d.name AS device_name
     FROM records r
     LEFT JOIN devices d ON d.code = r.device_code
     ORDER BY r.id DESC
     LIMIT 20'
)->fetchAll();

$statusText = ['online' => '在线', 'warn' => '告警', 'offline' => '离线'];
$recordText = ['ok' => '正常', 'bad' => '异常'];
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>设备巡检 - 后端测试页</title>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0; padding: 32px 20px 80px;
            font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
            background: #f5f6f8; color: #1f2937;
        }
        .wrap { max-width: 920px; margin: 0 auto; }
        h1 { font-size: 22px; margin: 0 0 8px; }
        .sub { color: #6b7280; font-size: 14px; margin-bottom: 28px; line-height: 1.7; }
        h2 { font-size: 16px; margin: 32px 0 12px; color: #374151; }
        table {
            width: 100%; border-collapse: collapse; background: #fff;
            border-radius: 10px; overflow: hidden; font-size: 14px;
        }
        th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #f3f4f6; }
        th { background: #fafafa; color: #6b7280; font-weight: 600; font-size: 13px; }
        tr:last-child td { border-bottom: none; }
        .online { color: #059669; font-weight: 600; }
        .warn { color: #d97706; font-weight: 600; }
        .offline { color: #dc2626; font-weight: 600; }
        .ok { color: #059669; font-weight: 600; }
        .bad { color: #dc2626; font-weight: 600; }
        .links { margin-top: 28px; font-size: 14px; line-height: 2; }
        .links a { color: #2563eb; text-decoration: none; }
        .links a:hover { text-decoration: underline; }
        code {
            background: #eef2ff; padding: 2px 6px;
            border-radius: 4px; font-size: 13px;
        }
        .tip {
            background: #fffbeb; border-left: 3px solid #f59e0b;
            padding: 14px 16px; border-radius: 6px;
            font-size: 14px; line-height: 1.7; margin-top: 32px;
        }
    </style>
</head>
<body>
<div class="wrap">
    <h1>设备巡检 — 后端测试页</h1>
    <div class="sub">
        看到这个页面说明 PHP 和数据库都通了。<br>
        小程序端调的就是下面「接口地址」里这几个文件。
    </div>

    <h2>设备台账（<?php echo count($devices); ?> 台）</h2>
    <table>
        <thead>
        <tr>
            <th>编号</th><th>名称</th><th>管理 IP</th><th>型号</th><th>VLAN</th><th>位置</th><th>状态</th>
        </tr>
        </thead>
        <tbody>
        <?php foreach ($devices as $d): ?>
            <tr>
                <td><code><?php echo htmlspecialchars($d['code']); ?></code></td>
                <td><?php echo htmlspecialchars($d['name']); ?></td>
                <td><?php echo htmlspecialchars($d['ip']); ?></td>
                <td><?php echo htmlspecialchars($d['model']); ?></td>
                <td><?php echo htmlspecialchars($d['vlan']); ?></td>
                <td><?php echo htmlspecialchars($d['location']); ?></td>
                <td class="<?php echo htmlspecialchars($d['status']); ?>">
                    <?php echo $statusText[$d['status']] ?? htmlspecialchars($d['status']); ?>
                </td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>

    <h2>最近巡检记录（最多 20 条）</h2>
    <table>
        <thead>
        <tr><th>ID</th><th>设备</th><th>结果</th><th>备注</th><th>时间</th></tr>
        </thead>
        <tbody>
        <?php if (count($records) === 0): ?>
            <tr><td colspan="5" style="text-align:center;color:#9ca3af;">暂无记录</td></tr>
        <?php endif; ?>
        <?php foreach ($records as $r): ?>
            <tr>
                <td><?php echo (int) $r['id']; ?></td>
                <td><?php echo htmlspecialchars($r['device_name'] ?? $r['device_code']); ?></td>
                <td class="<?php echo htmlspecialchars($r['status']); ?>">
                    <?php echo $recordText[$r['status']] ?? htmlspecialchars($r['status']); ?>
                </td>
                <td><?php echo htmlspecialchars($r['note']); ?></td>
                <td><?php echo htmlspecialchars($r['time']); ?></td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>

    <h2>接口地址</h2>
    <div class="links">
        <a href="api/devices.php">GET api/devices.php</a> — 设备列表<br>
        <a href="api/device.php?code=DEMO-02">GET api/device.php?code=DEMO-02</a> — 设备详情（含巡检记录）<br>
        <code>POST api/record_add.php</code> — 新增巡检记录（小程序端提交时用）
    </div>

    <div class="tip">
        <strong>下一步：</strong>这里能看到数据之后，打开微信开发者工具导入小程序项目。<br>
        记得勾选「详情 → 本地设置 → 不校验合法域名」，否则小程序请求会被拦下来。
    </div>
</div>
</body>
</html>
