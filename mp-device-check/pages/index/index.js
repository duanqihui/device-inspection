const { devices: mockDevices } = require('../../utils/data')
const api = require('../../utils/api')

Page({
  data: {
    keyword: '',
    list: [],
    stats: { total: 0, online: 0, warn: 0 },
    statusText: { online: '在线', warn: '告警', offline: '离线' },
    source: '',
    loading: true
  },

  // 从详情页返回时也重新读一遍，首页状态才会跟上。
  onShow() {
    return this.loadDevices()
  },

  onPullDownRefresh() {
    return this.loadDevices().then(() => wx.stopPullDownRefresh())
  },

  loadDevices() {
    if (this.pendingLoad) return this.pendingLoad

    this.setData({ loading: true })
    this.pendingLoad = api.getDevices().then((list) => {
      if (!Array.isArray(list)) throw new Error('设备列表格式不正确')
      this.allDevices = list
      this.setData({ source: 'api' })
    }).catch((error) => {
      console.warn('后端未连接，改用演示数据：', error)
      this.allDevices = mockDevices
      this.setData({ source: 'mock' })
    }).then(() => {
      this.renderList(this.data.keyword)
      this.setData({ loading: false })
      this.pendingLoad = null
    })

    return this.pendingLoad
  },

  renderList(keyword) {
    const all = this.allDevices || []
    const search = keyword.trim().toLowerCase()
    const list = search ? all.filter((item) =>
      item.name.toLowerCase().includes(search) || item.ip.includes(search)
    ) : all
    const online = all.filter((item) => item.status === 'online').length

    this.setData({ keyword, list, stats: { total: all.length, online, warn: all.length - online } })
  },

  onSearch(e) {
    this.renderList(e.detail.value)
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + encodeURIComponent(e.currentTarget.dataset.id) })
  }
})
