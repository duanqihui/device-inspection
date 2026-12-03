/**
 * 接口层
 *
 * 里面分成三部分：
 * 1. 工具函数：发 JSON 响应、读请求体
 * 2. 路由表：哪个请求方法 + 哪个路径，交给哪个函数处理
 * 3. 每个接口的具体实现：查库、改库、返回结果
 */
const db = require('./db')
const { HttpError } = require('./errors')

// 请求体上限 100KB。不设上限的话，别人发一个超大 body 就能把内存吃满
const MAX_BODY_SIZE = 100 * 1024

/* ========== 一、工具函数 ========== */

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  })
  res.end(body)
}

// 把请求体读出来并解析成对象（POST / PUT 用）
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let tooLarge = false

    req.on('data', chunk => {
      // 已经判定超限，后面的数据直接丢弃，不再占内存
      if (tooLarge) return

      size += chunk.length

      if (size > MAX_BODY_SIZE) {
        tooLarge = true
        chunks.length = 0
        // 注意：这里不能立刻 req.destroy()，否则 socket 被提前关掉，
        // 413 响应就发不出去，客户端只会看到连接被重置
        reject(new HttpError(413, '请求体过大'))
        return
      }

      chunks.push(chunk)
    })

    req.on('end', () => {
      if (tooLarge) return
      if (chunks.length === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        // 客户端发来的不是合法 JSON，属于请求方的问题，返回 400 而不是 500
        reject(new HttpError(400, '请求体不是合法的 JSON'))
      }
    })

    req.on('error', reject)
  })
}

// 新增和修改都要校验，抽出来复用
function validateDevice(body) {
  if (!body.name || !String(body.name).trim()) return '设备名称不能为空'
  if (!body.ip || !String(body.ip).trim()) return 'IP 地址不能为空'

  // 简单校验 IPv4 格式，避免把任意字符串存进"IP"字段
  const ip = String(body.ip).trim()
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return 'IP 地址格式不正确'

  return null
}

/* ========== 二、路由表 ========== */

const routes = [
  { method: 'GET',    pattern: /^\/api\/stats$/,                   handler: getStats },
  { method: 'GET',    pattern: /^\/api\/devices$/,                 handler: listDevices },
  { method: 'POST',   pattern: /^\/api\/devices$/,                 handler: createDevice },
  { method: 'GET',    pattern: /^\/api\/devices\/(\d+)$/,          handler: getDevice },
  { method: 'PUT',    pattern: /^\/api\/devices\/(\d+)$/,          handler: updateDevice },
  { method: 'DELETE', pattern: /^\/api\/devices\/(\d+)$/,          handler: deleteDevice },
  { method: 'GET',    pattern: /^\/api\/devices\/(\d+)\/records$/, handler: listRecords },
  { method: 'POST',   pattern: /^\/api\/devices\/(\d+)\/records$/, handler: createRecord }
]

async function handleApi(req, res, url) {
  for (const route of routes) {
    if (route.method !== req.method) continue

    const match = url.pathname.match(route.pattern)
    if (!match) continue

    // match.slice(1) 就是路径里的数字，比如 /api/devices/3 里的 "3"
    return route.handler(req, res, {
      params: match.slice(1),
      query: url.searchParams
    })
  }

  sendJson(res, 404, { message: '接口不存在' })
}

/* ========== 三、接口实现 ========== */

// GET /api/stats —— 顶部统计数字
function getStats(req, res) {
  const row = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'online' THEN 1 ELSE 0 END) AS online,
        SUM(CASE WHEN status != 'online' THEN 1 ELSE 0 END) AS abnormal
      FROM devices
    `)
    .get()

  sendJson(res, 200, {
    total: row.total ?? 0,
    online: row.online ?? 0,
    abnormal: row.abnormal ?? 0
  })
}

// GET /api/devices?keyword=xx&status=online —— 列表 + 搜索 + 筛选
function listDevices(req, res, { query }) {
  const keyword = (query.get('keyword') || '').trim()
  const status = (query.get('status') || '').trim()

  // 用 1 = 1 打头，后面就可以无脑拼 AND，不用判断第一个条件
  let sql = 'SELECT * FROM devices WHERE 1 = 1'
  const params = []

  if (keyword) {
    sql += ' AND (name LIKE ? OR ip LIKE ?)'
    params.push(`%${keyword}%`, `%${keyword}%`)
  }

  if (status) {
    sql += ' AND status = ?'
    params.push(status)
  }

  sql += ' ORDER BY id DESC'

  sendJson(res, 200, db.prepare(sql).all(...params))
}

// GET /api/devices/:id —— 单台设备
function getDevice(req, res, { params }) {
  const device = db.prepare('SELECT * FROM devices WHERE id = ?').get(Number(params[0]))

  if (!device) return sendJson(res, 404, { message: '设备不存在' })

  sendJson(res, 200, device)
}

// POST /api/devices —— 新增
async function createDevice(req, res) {
  const body = await readJsonBody(req)

  const error = validateDevice(body)
  if (error) return sendJson(res, 400, { message: error })

  const info = db
    .prepare(`
      INSERT INTO devices (name, ip, model, vlan, location, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      String(body.name).trim(),
      String(body.ip).trim(),
      String(body.model || '').trim(),
      String(body.vlan || '').trim(),
      String(body.location || '').trim(),
      body.status || 'online',
      new Date().toISOString()
    )

  // 201 表示「资源创建成功」
  sendJson(res, 201, { id: Number(info.lastInsertRowid) })
}

// PUT /api/devices/:id —— 修改
async function updateDevice(req, res, { params }) {
  const id = Number(params[0])

  const exists = db.prepare('SELECT id FROM devices WHERE id = ?').get(id)
  if (!exists) return sendJson(res, 404, { message: '设备不存在' })

  const body = await readJsonBody(req)

  const error = validateDevice(body)
  if (error) return sendJson(res, 400, { message: error })

  db.prepare(`
    UPDATE devices
    SET name = ?, ip = ?, model = ?, vlan = ?, location = ?, status = ?
    WHERE id = ?
  `).run(
    String(body.name).trim(),
    String(body.ip).trim(),
    String(body.model || '').trim(),
    String(body.vlan || '').trim(),
    String(body.location || '').trim(),
    body.status || 'online',
    id
  )

  sendJson(res, 200, { message: '已更新' })
}

// DELETE /api/devices/:id —— 删除（连带删掉它的巡检记录）
function deleteDevice(req, res, { params }) {
  const id = Number(params[0])

  db.prepare('DELETE FROM records WHERE device_id = ?').run(id)
  const info = db.prepare('DELETE FROM devices WHERE id = ?').run(id)

  if (info.changes === 0) return sendJson(res, 404, { message: '设备不存在' })

  sendJson(res, 200, { message: '已删除' })
}

// GET /api/devices/:id/records —— 某台设备的巡检记录
function listRecords(req, res, { params }) {
  const list = db
    .prepare('SELECT * FROM records WHERE device_id = ? ORDER BY id DESC')
    .all(Number(params[0]))

  sendJson(res, 200, list)
}

// POST /api/devices/:id/records —— 提交一条巡检记录
async function createRecord(req, res, { params }) {
  const deviceId = Number(params[0])

  const device = db.prepare('SELECT id FROM devices WHERE id = ?').get(deviceId)
  if (!device) return sendJson(res, 404, { message: '设备不存在' })

  const body = await readJsonBody(req)
  const result = body.result === 'abnormal' ? 'abnormal' : 'normal'

  const info = db
    .prepare('INSERT INTO records (device_id, result, note, created_at) VALUES (?, ?, ?, ?)')
    .run(deviceId, result, String(body.note || '').trim(), new Date().toISOString())

  // 提交巡检结果时顺手同步设备状态，保证列表和记录不会互相矛盾
  db.prepare('UPDATE devices SET status = ? WHERE id = ?').run(
    result === 'normal' ? 'online' : 'abnormal',
    deviceId
  )

  sendJson(res, 201, { id: Number(info.lastInsertRowid) })
}

module.exports = { handleApi }
