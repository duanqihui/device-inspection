/**
 * 接口自动化测试
 *
 * 运行：npm test
 * （等价于 node --test test/）
 *
 * 每个测试文件会启动一个独立的服务进程，用临时数据库，
 * 跑完自动清理，不会动到本地的 inspection.db。
 */
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')

const PORT = 34567
const BASE = `http://127.0.0.1:${PORT}`
const DB_PATH = path.join(os.tmpdir(), `device-inspection-test-${process.pid}.db`)

let server

/* ---------- 工具 ---------- */

function call(pathname, options = {}) {
  return fetch(BASE + '/api' + pathname, options)
}

function send(method, pathname, body, headers = { 'Content-Type': 'application/json' }) {
  return call(pathname, {
    method,
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body)
  })
}

// 用底层 http 模块发请求，用来测试 fetch 设不了的请求头（比如畸形 Host）
function rawRequest(pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: pathname, headers }, res => {
      let data = ''
      res.on('data', chunk => (data += chunk))
      res.on('end', () => resolve({ status: res.statusCode, body: data }))
    })
    req.on('error', reject)
    req.end()
  })
}

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DB_PATH },
    stdio: 'ignore'
  })

  // 轮询等待服务起来，最多 10 秒
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(BASE + '/api/stats')
      if (res.ok) return
    } catch {
      // 还没起来，继续等
    }
    await new Promise(resolve => setTimeout(resolve, 100))
  }

  throw new Error('服务未能在 10 秒内启动')
})

after(async () => {
  server?.kill()
  await new Promise(resolve => setTimeout(resolve, 300))

  for (const file of [DB_PATH, `${DB_PATH}-journal`]) {
    try {
      fs.rmSync(file, { force: true })
    } catch {
      // 删不掉不影响测试结论
    }
  }
})

/* ---------- 正常流程 ---------- */

test('统计接口：三种状态分开计数', async () => {
  const res = await call('/stats')
  assert.equal(res.status, 200)

  const data = await res.json()
  assert.deepEqual(data, { total: 5, online: 3, abnormal: 1, offline: 1 })
})

test('设备列表：返回全部示例设备', async () => {
  const res = await call('/devices')
  const list = await res.json()

  assert.equal(res.status, 200)
  assert.equal(list.length, 5)
})

test('搜索：按名称和 IP 都能匹配', async () => {
  const byName = await (await call('/devices?keyword=' + encodeURIComponent('核心'))).json()
  assert.equal(byName.length, 1)
  assert.equal(byName[0].name, '机房核心交换机')

  const byIp = await (await call('/devices?keyword=10.0.0.254')).json()
  assert.equal(byIp.length, 1)
})

test('筛选：abnormal 的数量要和统计接口对得上', async () => {
  const list = await (await call('/devices?status=abnormal')).json()
  const stats = await (await call('/stats')).json()

  // 这条断言就是为了防住「顶部显示异常 2 台、筛选只有 1 台」的口径不一致
  assert.equal(list.length, stats.abnormal)
})

test('新增设备：返回 201 和新 id', async () => {
  const res = await send('POST', '/devices', { name: '测试交换机', ip: '10.0.0.88' })
  assert.equal(res.status, 201)

  const { id } = await res.json()
  assert.ok(Number.isInteger(id))

  const created = await (await call(`/devices/${id}`)).json()
  assert.equal(created.name, '测试交换机')
  assert.equal(created.status, 'online')
})

test('修改设备：200 且数据真的变了', async () => {
  const { id } = await (await send('POST', '/devices', { name: '待改设备', ip: '10.0.0.89' })).json()

  const res = await send('PUT', `/devices/${id}`, {
    name: '已改设备',
    ip: '10.0.0.90',
    status: 'abnormal'
  })
  assert.equal(res.status, 200)

  const updated = await (await call(`/devices/${id}`)).json()
  assert.equal(updated.name, '已改设备')
  assert.equal(updated.status, 'abnormal')
})

test('巡检记录：提交异常后设备状态同步变化', async () => {
  const { id } = await (await send('POST', '/devices', { name: '巡检设备', ip: '10.0.0.91' })).json()

  const res = await send('POST', `/devices/${id}/records`, { result: 'abnormal', note: '端口灯不亮' })
  assert.equal(res.status, 201)

  const records = await (await call(`/devices/${id}/records`)).json()
  assert.equal(records.length, 1)
  assert.equal(records[0].result, 'abnormal')

  const device = await (await call(`/devices/${id}`)).json()
  assert.equal(device.status, 'abnormal')
})

test('删除设备：删掉后再查返回 404', async () => {
  const { id } = await (await send('POST', '/devices', { name: '删除测试', ip: '10.0.0.92' })).json()

  assert.equal((await send('DELETE', `/devices/${id}`)).status, 200)
  assert.equal((await call(`/devices/${id}`)).status, 404)
})

/* ---------- 参数校验 ---------- */

test('校验：缺少设备名称返回 400', async () => {
  const res = await send('POST', '/devices', { ip: '10.0.0.1' })
  assert.equal(res.status, 400)
})

test('校验：IP 格式非法返回 400', async () => {
  assert.equal((await send('POST', '/devices', { name: 'a', ip: '这不是IP' })).status, 400)
  // 999 超过 255，之前的正则放过了它
  assert.equal((await send('POST', '/devices', { name: 'a', ip: '999.999.999.999' })).status, 400)
})

test('校验：IPv6 地址是合法的', async () => {
  const res = await send('POST', '/devices', { name: 'v6设备', ip: 'fe80::1' })
  assert.equal(res.status, 201)
})

test('校验：status 只允许三个枚举值（防存储型 XSS）', async () => {
  const res = await send('POST', '/devices', {
    name: 'xss',
    ip: '10.0.0.2',
    status: '<img src=x onerror=alert(1)>'
  })
  assert.equal(res.status, 400)
})

test('校验：请求体是 null 或数组返回 400 而不是 500', async () => {
  assert.equal((await send('POST', '/devices', 'null')).status, 400)
  assert.equal((await send('POST', '/devices', '[1,2,3]')).status, 400)
})

test('校验：非法 JSON 返回 400', async () => {
  const res = await send('POST', '/devices', '{bad json')
  assert.equal(res.status, 400)
})

test('校验：修改时不传 status 返回 400，不能静默改成 online', async () => {
  const { id } = await (await send('POST', '/devices', { name: '状态保持', ip: '10.0.0.93' })).json()

  const res = await send('PUT', `/devices/${id}`, { name: '状态保持', ip: '10.0.0.93' })
  assert.equal(res.status, 400)
})

test('修改不存在的设备返回 404', async () => {
  const res = await send('PUT', '/devices/99999', { name: 'a', ip: '10.0.0.1', status: 'online' })
  assert.equal(res.status, 404)
})

test('查询不存在设备的巡检记录返回 404，而不是空数组', async () => {
  const res = await call('/devices/99999/records')
  assert.equal(res.status, 404)
})

/* ---------- 安全 ---------- */

test('安全：请求体超过 100KB 返回 413', async () => {
  const huge = JSON.stringify({ name: 'x'.repeat(200 * 1024), ip: '10.0.0.1' })
  const res = await send('POST', '/devices', huge)
  assert.equal(res.status, 413)
})

test('安全：非 JSON 的 Content-Type 返回 415', async () => {
  const res = await send('POST', '/devices', { name: 'a', ip: '10.0.0.1' }, {
    'Content-Type': 'text/plain'
  })
  assert.equal(res.status, 415)
})

test('安全：畸形 Host 头不会打崩进程', async () => {
  const res = await rawRequest('/api/devices', { Host: 'exa mple' })
  assert.equal(res.status, 400)

  // 关键：服务还活着
  const alive = await call('/stats')
  assert.equal(alive.status, 200)
})

test('安全：路径穿越读不到 public 之外的文件', async () => {
  for (const payload of ['/../server.js', '/..%2fserver.js', '/..%5cserver.js']) {
    const res = await fetch(BASE + payload)
    assert.ok(res.status === 403 || res.status === 404, `${payload} 返回了 ${res.status}`)
  }
})
