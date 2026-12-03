/**
 * 入口文件：创建 HTTP 服务
 *
 * 运行方式：node server.js
 * 默认端口 3000，也可以自己指定：set PORT=8080 && node server.js
 */
const http = require('node:http')
const { handleApi } = require('./src/api')
const { serveStatic } = require('./src/static')

const PORT = process.env.PORT || 3000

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

  const url = new URL(req.url, `http://${req.headers.host}`)

  try {
    // 路径以 /api/ 开头走接口逻辑，否则当成静态文件
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url)
    } else {
      await serveStatic(res, url.pathname)
    }
  } catch (err) {
    console.error('请求处理出错：', err)
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
    }
    res.end(JSON.stringify({ message: '服务器内部错误' }))
  }
})

server.listen(PORT, () => {
  console.log(`服务已启动：http://localhost:${PORT}`)
})
