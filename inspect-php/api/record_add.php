<?php
/** POST api/record_add.php：保存巡检记录，并根据结果更新台账状态。 */

require __DIR__ . '/../config.php';

requireMethod('POST');
$body = readJsonBody();
$deviceCode = readDeviceCode($body['deviceCode'] ?? null);
$status = $body['status'] ?? null;
$note = $body['note'] ?? '';

if (!in_array($status, ['ok', 'bad'], true)) {
    fail('巡检结果只能是正常或异常');
}
if (!is_string($note) || strlen($note) > 800) {
    fail('备注必须是文本且不能过长');
}
$note = trim($note);

$pdo = db();
$stmt = $pdo->prepare('SELECT code FROM devices WHERE code = ?');
$stmt->execute([$deviceCode]);
if (!$stmt->fetch()) {
    fail('设备不存在', 404);
}

$time = date('Y-m-d H:i');
$deviceStatus = $status === 'ok' ? 'online' : 'warn';

// 两步要么都成功，要么都撤销，避免只存了记录却没更新设备状态。
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare('INSERT INTO records (device_code, time, status, note) VALUES (?, ?, ?, ?)');
    $stmt->execute([$deviceCode, $time, $status, $note]);
    $id = (int) $pdo->lastInsertId();

    $stmt = $pdo->prepare('UPDATE devices SET status = ? WHERE code = ?');
    $stmt->execute([$deviceStatus, $deviceCode]);
    $pdo->commit();
} catch (Throwable $error) {
    $pdo->rollBack();
    throw $error;
}

json(['id' => $id, 'deviceCode' => $deviceCode, 'time' => $time, 'status' => $status, 'note' => $note, 'deviceStatus' => $deviceStatus], 201);
