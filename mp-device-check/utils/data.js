// 服务未启动时，仅用这些模拟设备演示页面。不指向任何真实网络。
const devices = [
  { id: 'DEMO-01', name: '演示接入交换机', ip: '192.0.2.11', model: 'DEMO-SW-24', vlan: '110', location: '演示区一 · 设备柜', status: 'online' },
  { id: 'DEMO-02', name: '演示无线 AP', ip: '192.0.2.12', model: 'DEMO-AP-01', vlan: '120', location: '演示区一 · 走廊', status: 'warn' },
  { id: 'DEMO-03', name: '演示监控摄像头', ip: '198.51.100.21', model: 'DEMO-CAM-01', vlan: '130', location: '演示区二 · 出入口', status: 'offline' },
  { id: 'DEMO-04', name: '演示汇聚交换机', ip: '203.0.113.31', model: 'DEMO-SW-48', vlan: '110', location: '演示区二 · 设备柜', status: 'online' }
]

const records = [
  { id: 1, deviceId: 'DEMO-01', time: '2026-12-01 09:15', status: 'ok', note: '端口指示灯正常' },
  { id: 2, deviceId: 'DEMO-02', time: '2026-12-01 09:30', status: 'bad', note: '需要复查供电' }
]

module.exports = { devices, records }
