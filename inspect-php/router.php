<?php
/** 本机演示只开放测试页与三个接口，不直接提供数据库等文件。 */

$routes = [
    '/' => '/index.php',
    '/index.php' => '/index.php',
    '/api/devices.php' => '/api/devices.php',
    '/api/device.php' => '/api/device.php',
    '/api/record_add.php' => '/api/record_add.php',
];

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (!is_string($path) || !isset($routes[$path])) {
    http_response_code(404);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"message":"页面不存在"}';
    return;
}

require __DIR__ . $routes[$path];
