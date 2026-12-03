/**
 * 统一的 HTTP 错误类型
 *
 * 处理函数里直接 throw new HttpError(400, '...')，
 * 最外层 server.js 会读 err.status 决定返回什么状态码。
 */
class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

module.exports = { HttpError }
