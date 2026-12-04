<?php
/** PDO 把 PHP 和数据库连起来；第一次打开演示库时建表并填入模拟数据。 */

date_default_timezone_set('Asia/Shanghai');

set_exception_handler(function (Throwable $error) {
    error_log((string) $error);
    fail('本地后端出错，请查看 PHP 服务窗口。', 500);
});

function db(): PDO
{
    static $connection = null;
    if ($connection !== null) {
        return $connection;
    }

    // 可用环境变量为测试指定独立数据库，不覆盖已有的 inspect.db。
    $file = getenv('INSPECT_DB_PATH') ?: __DIR__ . '/data/demo.sqlite';
    $dir = dirname($file);
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('无法创建本地数据库目录');
    }

    $pdo = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA foreign_keys = ON');

    // 建表和填数据一起成功；后续打开不重复加入示例行。
    if ((int) $pdo->query('PRAGMA user_version')->fetchColumn() === 0) {
        $pdo->beginTransaction();
        try {
            initSchema($pdo);
            $pdo->exec('PRAGMA user_version = 1');
            $pdo->commit();
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
    }

    return $connection = $pdo;
}

function initSchema(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE devices (
            code TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            ip TEXT NOT NULL,
            model TEXT NOT NULL,
            vlan TEXT NOT NULL,
            location TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('online', 'warn', 'offline'))
        );
        CREATE TABLE records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            device_code TEXT NOT NULL REFERENCES devices(code),
            time TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('ok', 'bad')),
            note TEXT NOT NULL DEFAULT ''
        );
    ");

    // 名称、型号和地址都是模拟的；IP 使用专供文档示例的网段。
    $devices = [
        ['DEMO-01', '演示接入交换机', '192.0.2.11', 'DEMO-SW-24', '110', '演示区一 · 设备柜', 'online'],
        ['DEMO-02', '演示无线 AP', '192.0.2.12', 'DEMO-AP-01', '120', '演示区一 · 走廊', 'warn'],
        ['DEMO-03', '演示监控摄像头', '198.51.100.21', 'DEMO-CAM-01', '130', '演示区二 · 出入口', 'offline'],
        ['DEMO-04', '演示汇聚交换机', '203.0.113.31', 'DEMO-SW-48', '110', '演示区二 · 设备柜', 'online'],
    ];
    $insertDevice = $pdo->prepare('INSERT INTO devices (code, name, ip, model, vlan, location, status) VALUES (?, ?, ?, ?, ?, ?, ?)');
    foreach ($devices as $device) {
        $insertDevice->execute($device);
    }

    $records = [
        ['DEMO-01', '2026-12-01 09:15', 'ok', '端口指示灯正常'],
        ['DEMO-02', '2026-12-01 09:30', 'bad', '需要复查供电'],
    ];
    $insertRecord = $pdo->prepare('INSERT INTO records (device_code, time, status, note) VALUES (?, ?, ?, ?)');
    foreach ($records as $record) {
        $insertRecord->execute($record);
    }
}

function json($data, int $code = 200): void
{
    $body = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo $body;
    exit;
}

function fail(string $message, int $code = 400): void
{
    json(['message' => $message], $code);
}

function requireMethod(string $method): void
{
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        header('Allow: ' . $method . ', OPTIONS');
        http_response_code(204);
        exit;
    }
    if ($_SERVER['REQUEST_METHOD'] !== $method) {
        header('Allow: ' . $method . ', OPTIONS');
        fail('只支持 ' . $method, 405);
    }
}

function readJsonBody(): array
{
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== 'application/json') {
        fail('请求格式应为 JSON', 415);
    }
    $raw = file_get_contents('php://input', false, null, 0, 4097);
    if ($raw === false) {
        fail('无法读取请求内容');
    }
    if (strlen($raw) > 4096) {
        fail('请求内容过长', 413);
    }
    $data = json_decode($raw);
    if (!$data instanceof stdClass) {
        fail('请求内容应为一个有效的 JSON 对象');
    }
    return (array) $data;
}

function readDeviceCode($value): string
{
    if (!is_string($value) || !preg_match('/^[A-Z0-9-]{1,32}$/D', trim($value))) {
        fail('请提供有效的设备编号');
    }
    return trim($value);
}
