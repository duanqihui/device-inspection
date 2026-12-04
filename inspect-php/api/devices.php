<?php
/**
 * GET  api/devices.php
 * 返回全部设备（字段和小程序里原来那份假数据保持一致）
 */

require __DIR__ . '/../config.php';

requireMethod('GET');

$pdo = db();

$rows = $pdo->query(
    'SELECT code AS id, name, ip, model, vlan, location, status
     FROM devices
     ORDER BY code ASC'
)->fetchAll();

json($rows);
