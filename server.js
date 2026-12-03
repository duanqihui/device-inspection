/**
 * 入口文件：创建 HTTP 服务
 *
 * 运行方式：node server.js
 * 默认端口 3000，也可以自己指定：set PORT=8080 && node server.js
 */
const http = require('node:http')
const { handleApi } = require('./src/api')
const { serveStatic } = require('./src/static')
const { HttpError } = require('./src/errors')

const PORT = process.env.PORT || 3000

// 只监听本机回环地址。默认 listen(PORT) 会绑到 0.0.0.0，
// 同网段的其他机器也能访问，而这种本地小工具没有任何鉴权
const HOST = process.env.HOST || '127.0.0.1'

function isJsonRequest(req) {
  const type = req.headers['content-type'] || ''
  return type.toLowerCase().includes('application/json')
}

const server = http.createServer(async (req, res) => {
  // 开发阶段允许跨域，方便前端单独调试
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  // 浏览器发 PUT / DELETE 请求前会先发一个 OPTIONS 预检请求，直接放行
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  try {
    // new URL 必须放在 try 里：Host 头是客户端可控的，
    // 传一个畸形 Host（比如 "exa mple"）会让 URL 解析抛错，
    // 没被捕获的话整个进程直接崩掉。
    let url
    try {
      url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
    } catch {
      throw new HttpError(400, '非法的请求地址')
    }

    // 路径以 /api/ 开头走接口逻辑，否则当成静态文件
    if (url.pathname.startsWith('/api/')) {
      // 只接受 JSON 请求体。不校验的话，text/plain 属于 CORS 简单请求、
      // 不触发预检，浏览器里任意页面都能往本地接口写数据
      if ((req.method === 'POST' || req.method === 'PUT') && !isJsonRequest(req)) {
        throw new HttpError(415, '请求体必须是 application/json')
      }

      await handleApi(req, res, url)
    } else {
      await serveStatic(res, url.pathname)
    }
  } catch (err) {
    // 业务主动抛的 HttpError 用它自带的状态码，其余一律 500
    const status = err instanceof HttpError ? err.status : 500

    if (status >= 500) {
      console.error('请求处理出错：', err)
    }

    if (!res.headersSent) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    }
    res.end(JSON.stringify({ message: status >= 500 ? '服务器内部错误' : err.message }))
  }
})

server.listen(PORT, HOST, () => {
  console.log(`服务已启动：http://${HOST}:${PORT}`)
})
