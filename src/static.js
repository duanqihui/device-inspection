/**
 * 静态文件服务
 *
 * 把 public 目录当成网站根目录，浏览器请求 / 就返回 public/index.html
 */
const fs = require('node:fs/promises')
const path = require('node:path')

const PUBLIC_DIR = path.join(__dirname, '..', 'public')

// 不同后缀要返回不同的 Content-Type，浏览器才知道怎么解析
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
}

async function serveStatic(res, pathname) {
  // 访问根路径时给首页
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
  const filePath = path.join(PUBLIC_DIR, relative)

  // 检查路径有没有跑出 public 目录
  const rel = path.relative(PUBLIC_DIR, filePath)
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('403 禁止访问')
    return
  }

  try {
    const content = await fs.readFile(filePath)
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
    res.writeHead(200, { 'Content-Type': type })
    res.end(content)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('404 页面不存在')
  }
}

module.exports = { serveStatic }
