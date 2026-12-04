import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const databasePath = process.env.INSPECTION_WEB_DB || fileURLToPath(new URL('./data/web.sqlite', import.meta.url))
if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true })
const db = new DatabaseSync(databasePath)
db.exec(`
  CREATE TABLE IF NOT EXISTS devices (
    code TEXT PRIMARY KEY, name TEXT NOT NULL, ip TEXT NOT NULL,
    model TEXT NOT NULL, location TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('online', 'warn', 'offline'))
  );
  CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY, device_code TEXT NOT NULL REFERENCES devices(code),
    time TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('ok', 'bad')), note TEXT NOT NULL
  );
  INSERT OR IGNORE INTO devices VALUES
    ('DEMO-01', '演示接入交换机', '192.0.2.11', 'DEMO-SW-24', '设备柜', 'online'),
    ('DEMO-02', '演示无线 AP', '192.0.2.12', 'DEMO-AP-01', '走廊', 'warn'),
    ('DEMO-03', '演示监控摄像头', '198.51.100.21', 'DEMO-CAM-01', '出入口', 'offline');
`)

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const mime = { js: 'text/javascript', css: 'text/css' }
const port = Number(process.env.PORT ?? 3000)

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(data))
}

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function readRecord(request) {
  const contentType = request.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/json') throw new RequestError(415, '请求格式应为 JSON')
  let size = 0
  const chunks = []
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > 4096) {
      request.resume()
      throw new RequestError(413, '请求内容过长')
    }
    chunks.push(chunk)
  }
  let record
  try {
    record = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new RequestError(400, '请求内容应为 JSON 对象')
  }
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new RequestError(400, '请求内容应为 JSON 对象')
  }
  const { status, note = '' } = record
  if (!['ok', 'bad'].includes(status)) throw new RequestError(400, '巡检结果无效')
  if (typeof note !== 'string' || note.length > 200) throw new RequestError(400, '备注最多 200 字')
  return { status, note: note.trim() }
}

function saveRecord(code, { status, note }) {
  const time = new Date().toISOString()
  const deviceStatus = status === 'ok' ? 'online' : 'warn'
  db.exec('BEGIN')
  try {
    const entry = db.prepare('INSERT INTO records (device_code, time, status, note) VALUES (?, ?, ?, ?)')
      .run(code, time, status, note)
    db.prepare('UPDATE devices SET status = ? WHERE code = ?').run(deviceStatus, code)
    db.exec('COMMIT')
    return { id: Number(entry.lastInsertRowid), time, status, note, deviceStatus }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function serveWeb(pathname, response) {
  const asset = /^\/assets\/([\w-]+\.(js|css))$/.exec(pathname)
  if (pathname !== '/' && !asset) throw new RequestError(404, '页面不存在')
  let content
  try {
    content = readFileSync(join(dist, asset ? pathname : 'index.html'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    if (asset) throw new RequestError(404, '资源不存在')
    throw new RequestError(503, '请先执行 pnpm build')
  }
  const type = asset ? mime[asset[2]] : 'text/html'
  response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` })
  response.end(content)
}

async function handle(request, response) {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost')
  if (pathname === '/api/devices' && request.method === 'GET') {
    const all = db.prepare('SELECT code, name, ip, status FROM devices ORDER BY code').all()
    const keyword = (searchParams.get('keyword') ?? '').trim().toLowerCase()
    const devices = all.filter(({ name, ip }) => name.toLowerCase().includes(keyword) || ip.includes(keyword))
    return json(response, 200, { devices, total: all.length, online: all.filter(({ status }) => status === 'online').length })
  }

  const route = /^\/api\/devices\/([A-Z0-9-]{1,32})(\/records)?$/.exec(pathname)
  if (route) {
    const [, code, isRecords] = route
    const method = isRecords ? 'POST' : 'GET'
    if (request.method !== method) {
      response.setHeader('Allow', method)
      throw new RequestError(405, `只支持 ${method}`)
    }
    const device = db.prepare('SELECT * FROM devices WHERE code = ?').get(code)
    if (!device) throw new RequestError(404, '设备不存在')
    if (isRecords) return json(response, 201, saveRecord(code, await readRecord(request)))
    const records = db.prepare('SELECT id, time, status, note FROM records WHERE device_code = ? ORDER BY id DESC').all(code)
    return json(response, 200, { ...device, records })
  }

  if (request.method === 'GET') return serveWeb(pathname, response)
  throw new RequestError(404, '接口不存在')
}

const server = createServer((request, response) => {
  handle(request, response).catch((error) => {
    if (response.destroyed) return
    if (error instanceof RequestError) return json(response, error.status, { message: error.message })
    console.error(error)
    json(response, 500, { message: '服务暂时无法处理请求' })
  })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`设备巡检网页：http://127.0.0.1:${server.address().port}`)
})
