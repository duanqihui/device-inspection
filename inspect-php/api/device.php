<?php
/** GET api/device.php?code=DEMO-01：返回单个设备及其巡检记录。 */

require __DIR__ . '/../config.php';

requireMethod('GET');
$code = readDeviceCode($_GET['code'] ?? null);

$pdo = db();

// 设备本身
$stmt = $pdo->prepare(
    'SELECT code AS id, name, ip, model, vlan, location, status
     FROM devices WHERE code = ?'
);
$stmt->execute([$code]);
$device = $stmt->fetch();

if (!$device) {
    fail('设备不存在', 404);
}

// 这台设备的巡检记录，新的排前面
$stmt = $pdo->prepare(
    'SELECT id, time, status, note FROM records WHERE device_code = ? ORDER BY id DESC'
);
$stmt->execute([$code]);
$device['records'] = $stmt->fetchAll();

json($device);
