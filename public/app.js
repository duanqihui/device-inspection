/**
 * 前端逻辑
 *
 * 职责只有两件事：
 * 1. 调后端接口（fetch）
 * 2. 把拿到的数据渲染到页面上
 */
const API = '/api'

// 页面状态都放在这里，避免变量散落各处
const state = {
  devices: [],
  currentDeviceId: null
}

const STATUS_TEXT = { online: '在线', abnormal: '异常', offline: '离线' }
const RESULT_TEXT = { normal: '正常', abnormal: '异常' }

/* ================= 接口封装 ================= */

async function request(path, options = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  })

  const data = await res.json().catch(() => ({}))

  // 后端返回 4xx / 5xx 时抛错，交给调用方 catch
  if (!res.ok) throw new Error(data.message || '请求失败')

  return data
}

const api = {
  stats: () => request('/stats'),

  listDevices(keyword, status) {
    const params = new URLSearchParams()
    if (keyword) params.set('keyword', keyword)
    if (status) params.set('status', status)
    const qs = params.toString()
    return request('/devices' + (qs ? '?' + qs : ''))
  },

  createDevice: body => request('/devices', { method: 'POST', body: JSON.stringify(body) }),
  updateDevice: (id, body) => request('/devices/' + id, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDevice: id => request('/devices/' + id, { method: 'DELETE' }),
  listRecords: id => request(`/devices/${id}/records`),
  createRecord: (id, body) =>
    request(`/devices/${id}/records`, { method: 'POST', body: JSON.stringify(body) })
}

/* ================= 渲染 ================= */

// 把用户输入里的特殊字符转义，避免把 HTML 结构撑坏
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  })
}

function renderStats(stats) {
  document.getElementById('stat-total').textContent = stats.total
  document.getElementById('stat-online').textContent = stats.online
  document.getElementById('stat-abnormal').textContent = stats.abnormal
  document.getElementById('stat-offline').textContent = stats.offline
}

function renderDevices(list) {
  const tbody = document.getElementById('device-body')

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty">没有匹配的设备</td></tr>'
    return
  }

  tbody.innerHTML = list
    .map(
      item => `
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.ip)}</td>
        <td>${escapeHtml(item.model)}</td>
        <td>${escapeHtml(item.vlan)}</td>
        <td>${escapeHtml(item.location)}</td>
        <td><span class="tag tag-${escapeHtml(item.status)}">${escapeHtml(STATUS_TEXT[item.status] || item.status)}</span></td>
        <td class="actions">
          <button data-action="detail" data-id="${item.id}">详情</button>
          <button data-action="edit" data-id="${item.id}">编辑</button>
          <button data-action="delete" data-id="${item.id}">删除</button>
        </td>
      </tr>`
    )
    .join('')
}

function renderRecords(records) {
  const list = document.getElementById('record-list')

  if (records.length === 0) {
    list.innerHTML = '<li style="color:#8b95a6">暂无巡检记录</li>'
    return
  }

  list.innerHTML = records
    .map(
      record => `
      <li>
        <span class="tag tag-${record.result === 'normal' ? 'online' : 'abnormal'}">${escapeHtml(RESULT_TEXT[record.result] || record.result)}</span>
        ${escapeHtml(record.note) || '—'}
        <span class="time">${new Date(record.created_at).toLocaleString('zh-CN')}</span>
      </li>`
    )
    .join('')
}

/* ================= 数据加载 ================= */

// 请求序号：用来丢弃过期的响应，防止先发的慢请求覆盖后发的快请求
let loadSeq = 0

async function loadAll() {
  const seq = ++loadSeq

  const keyword = document.getElementById('keyword').value.trim()
  const status = document.getElementById('status-filter').value

  try {
    // 列表和统计互不依赖，同时发请求更快
    const [list, stats] = await Promise.all([api.listDevices(keyword, status), api.stats()])

    // 期间又有新的请求发出去过，这次结果已经过期，直接丢掉
    if (seq !== loadSeq) return

    state.devices = list
    renderDevices(list)
    renderStats(stats)
  } catch (err) {
    if (seq === loadSeq) alert('加载失败：' + err.message)
  }
}

/* ================= 弹窗控制 ================= */

function openModal() {
  document.getElementById('modal').classList.remove('hidden')
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden')
}

function closeDetail() {
  document.getElementById('detail').classList.add('hidden')
  state.currentDeviceId = null
}

// 打开新增/编辑表单。传了设备就是编辑，不传就是新增
function openForm(device = null) {
  document.getElementById('modal-title').textContent = device ? '编辑设备' : '新增设备'
  document.getElementById('f-id').value = device ? device.id : ''
  document.getElementById('f-name').value = device ? device.name : ''
  document.getElementById('f-ip').value = device ? device.ip : ''
  document.getElementById('f-model').value = device ? device.model || '' : ''
  document.getElementById('f-vlan').value = device ? device.vlan || '' : ''
  document.getElementById('f-location').value = device ? device.location || '' : ''
  document.getElementById('f-status').value = device ? device.status : 'online'
  openModal()
}

/* ================= 详情页 ================= */

async function openDetail(id) {
  try {
    const item = state.devices.find(d => d.id === id)
    if (!item) return

    state.currentDeviceId = id

    document.getElementById('detail-title').textContent = item.name
    document.getElementById('detail-info').innerHTML = `
      <dt>管理 IP</dt><dd>${escapeHtml(item.ip)}</dd>
      <dt>型号</dt><dd>${escapeHtml(item.model) || '—'}</dd>
      <dt>VLAN</dt><dd>${escapeHtml(item.vlan) || '—'}</dd>
      <dt>位置</dt><dd>${escapeHtml(item.location) || '—'}</dd>
      <dt>状态</dt><dd><span class="tag tag-${escapeHtml(item.status)}">${escapeHtml(STATUS_TEXT[item.status] || item.status)}</span></dd>
    `

    const records = await api.listRecords(id)

    // 请求期间如果又点了别的设备，这次结果已经过期，不要再渲染
    if (state.currentDeviceId !== id) return

    renderRecords(records)
    document.getElementById('detail').classList.remove('hidden')
  } catch (err) {
    alert('打开详情失败：' + err.message)
  }
}

/* ================= 事件绑定 ================= */

// 搜索：输入时查询，但加 300ms 防抖，避免每敲一个字就发一次请求
let searchTimer = null
document.getElementById('keyword').addEventListener('input', () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(loadAll, 300)
})

// 状态筛选
document.getElementById('status-filter').addEventListener('change', loadAll)

// 新增按钮
document.getElementById('btn-add').addEventListener('click', () => openForm())

// 取消按钮
document.getElementById('btn-cancel').addEventListener('click', closeModal)

// 表单提交：根据有没有 id 判断是新增还是修改
document.getElementById('device-form').addEventListener('submit', async event => {
  event.preventDefault()

  const id = document.getElementById('f-id').value
  const body = {
    name: document.getElementById('f-name').value.trim(),
    ip: document.getElementById('f-ip').value.trim(),
    model: document.getElementById('f-model').value.trim(),
    vlan: document.getElementById('f-vlan').value.trim(),
    location: document.getElementById('f-location').value.trim(),
    status: document.getElementById('f-status').value
  }

  try {
    if (id) {
      await api.updateDevice(Number(id), body)
    } else {
      await api.createDevice(body)
    }
    closeModal()
    await loadAll()
  } catch (err) {
    alert('保存失败：' + err.message)
  }
})

// 表格里的「详情 / 编辑 / 删除」用事件委托统一处理
document.getElementById('device-body').addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]')
  if (!button) return

  const id = Number(button.dataset.id)
  const action = button.dataset.action

  if (action === 'detail') {
    openDetail(id)
    return
  }

  if (action === 'edit') {
    const device = state.devices.find(d => d.id === id)
    if (device) openForm(device)
    return
  }

  if (action === 'delete') {
    const device = state.devices.find(d => d.id === id)
    if (!confirm(`确定删除「${device ? device.name : '该设备'}」吗？`)) return

    try {
      await api.deleteDevice(id)
      await loadAll()
    } catch (err) {
      alert('删除失败：' + err.message)
    }
  }
})

// 详情页：记录正常 / 记录异常
async function submitRecord(result) {
  if (!state.currentDeviceId) return

  const note = document.getElementById('record-note').value.trim()

  try {
    await api.createRecord(state.currentDeviceId, { result, note })
    document.getElementById('record-note').value = ''
    renderRecords(await api.listRecords(state.currentDeviceId))
    await loadAll()
  } catch (err) {
    alert('提交失败：' + err.message)
  }
}

document.getElementById('btn-record-normal').addEventListener('click', () => submitRecord('normal'))
document.getElementById('btn-record-abnormal').addEventListener('click', () => submitRecord('abnormal'))
document.getElementById('btn-detail-close').addEventListener('click', closeDetail)

// 点遮罩层关闭弹窗
document.querySelectorAll('.modal').forEach(modal => {
  modal.addEventListener('click', event => {
    if (event.target === modal) {
      modal.classList.add('hidden')
      state.currentDeviceId = null
    }
  })
})

// 页面打开后先加载一次数据
loadAll()
