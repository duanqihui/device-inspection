// 接口封装：把 wx.request 包成 Promise，页面里就能用 .then() 写
const { baseUrl } = require('./config')

/**
 * 发一个请求
 * @param {string} path   接口路径，比如 '/api/devices.php'
 * @param {string} method GET 或 POST
 * @param {object} data   POST 的请求体
 */
function request(path, method = 'GET', data) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: baseUrl + path,
      method,
      data,
      timeout: 4000,
      header: method === 'POST' ? { 'content-type': 'application/json' } : {},
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data)
        } else {
          // 后端返回的错误，比如 { message: '设备不存在' }
          const msg = (res.data && res.data.message) || ('HTTP ' + res.statusCode)
          const error = new Error(msg)
          error.statusCode = res.statusCode
          reject(error)
        }
      },
      fail(err) {
        reject(err)
      }
    })
  })
}

module.exports = {
  // 设备列表
  getDevices() {
    return request('/api/devices.php')
  },

  // 设备详情，带上巡检记录
  getDevice(code) {
    return request('/api/device.php?code=' + encodeURIComponent(code))
  },

  // 新增一条巡检记录
  // status 传 'ok' 或 'bad'
  addRecord(deviceCode, status, note) {
    return request('/api/record_add.php', 'POST', {
      deviceCode,
      status,
      note
    })
  }
}
