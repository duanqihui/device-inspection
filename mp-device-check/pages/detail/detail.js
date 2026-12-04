const { devices: mockDevices, records: mockRecords } = require('../../utils/data')
const api = require('../../utils/api')

Page({
  data: {
    device: null,
    records: [],
    statusText: { online: '在线', warn: '告警', offline: '离线' },
    recordStatusText: { ok: '正常', bad: '异常' },
    submitting: false,
    loading: true,
    source: '',
    error: ''
  },

  onLoad(options) {
    this.deviceId = options.id || ''
    return this.loadDevice()
  },

  loadDevice() {
    this.setData({ loading: true, error: '' })
    if (!this.deviceId) {
      this.setData({ loading: false, error: '没有设备编号，请从首页重新进入' })
      return Promise.resolve()
    }

    return api.getDevice(this.deviceId).then((device) => {
      if (!device || !device.id || !Array.isArray(device.records)) {
        throw new Error('设备详情格式不正确')
      }
      this.setData({ device, records: device.records, source: 'api' })
    }).catch((error) => {
      if (error.statusCode === 404) {
        this.setData({ device: null, records: [], source: '', error: '找不到这台设备，请返回首页' })
        return
      }
      console.warn('后端未连接，尝试显示演示数据：', error)
      const device = mockDevices.find((item) => item.id === this.deviceId) || null
      this.setData({
        device,
        records: mockRecords.filter((item) => item.deviceId === this.deviceId),
        source: 'mock',
        error: device ? '' : '找不到这台设备，请返回首页'
      })
    }).then(() => this.setData({ loading: false }))
  },

  onCheck(e) {
    if (this.data.loading || this.data.submitting || !this.data.device || this.data.source !== 'api') return

    const status = e.currentTarget.dataset.status
    const note = status === 'ok' ? '巡检正常' : '发现异常，待处理'
    this.setData({ submitting: true })

    return api.addRecord(this.data.device.id, status, note).then((record) => {
      // 后端确认保存后，直接用返回值更新这页，避免再次请求才看见结果。
      this.setData({
        device: Object.assign({}, this.data.device, { status: record.deviceStatus }),
        records: [record].concat(this.data.records)
      })
      wx.showToast({ title: '已保存', icon: 'success' })
    }).catch((error) => {
      console.error('提交失败', error)
      wx.showToast({ title: error.message || '提交失败，请重试', icon: 'none' })
    }).then(() => this.setData({ submitting: false }))
  }
})
