import { getDevice, getDevices, saveRecord } from './api.js'
import './style.css'

type Status = 'online' | 'warn' | 'offline'
interface Device { code: string; name: string; ip: string; status: Status }
interface RecordEntry { time: string; status: 'ok' | 'bad'; note: string }
interface Detail extends Device { model: string; location: string; records: RecordEntry[] }

const search = document.querySelector<HTMLInputElement>('#search')!
const summary = document.querySelector('#summary')!
const devices = document.querySelector('#devices')!
const detail = document.querySelector('#detail')!
const feedback = document.querySelector('#feedback')!
const labels: Record<Status, string> = { online: '在线', warn: '告警', offline: '离线' }
let selected = ''
let listRequest = 0
let detailRequest = 0

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

function report(error: unknown) {
  feedback.textContent = error instanceof Error ? error.message : '操作失败，请重试'
}

async function loadList() {
  const request = ++listRequest
  try {
    const data: { devices: Device[]; total: number; online: number } = await getDevices(search.value.trim())
    if (request !== listRequest) return
    summary.textContent = `共 ${data.total} 台设备 · ${data.online} 台在线`
    devices.replaceChildren(...data.devices.map((device) => {
      const row = element('li')
      const button = element('button', device.name)
      button.className = 'device'
      button.setAttribute('aria-pressed', String(selected === device.code))
      button.append(element('span', `${device.ip} · ${labels[device.status]}`))
      button.onclick = () => {
        devices.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false')
        button.setAttribute('aria-pressed', 'true')
        void loadDetail(device.code)
      }
      row.append(button)
      return row
    }))
    if (data.devices.length === 0) devices.append(element('li', '没有匹配的设备'))
  } catch (error) {
    if (request === listRequest) report(error)
  }
}

async function loadDetail(code: string) {
  selected = code
  const request = ++detailRequest
  detail.replaceChildren(element('p', '正在加载设备…'))
  feedback.textContent = ''
  try {
    const data: Detail = await getDevice(code)
    if (request === detailRequest) renderDetail(data)
  } catch (error) {
    if (request !== detailRequest) return
    detail.replaceChildren(element('p', '加载失败，请重新选择设备。'))
    report(error)
  }
}

function renderDetail(device: Detail) {
  const form = element('form')
  const status = element('select')
  status.id = 'result'
  status.add(new Option('正常', 'ok'))
  status.add(new Option('异常', 'bad'))
  const resultLabel = element('label', '巡检结果')
  resultLabel.htmlFor = status.id
  const note = element('textarea')
  note.id = 'note'
  note.maxLength = 200
  note.rows = 2
  const noteLabel = element('label', '备注')
  noteLabel.htmlFor = note.id
  const submit = element('button', '保存巡检记录')
  form.append(resultLabel, status, noteLabel, note, submit)
  form.onsubmit = async (event) => {
    event.preventDefault()
    submit.disabled = true
    try {
      await saveRecord(device.code, status.value, note.value)
      if (selected === device.code) {
        await loadDetail(device.code)
        if (selected === device.code && !feedback.textContent) feedback.textContent = '巡检记录已保存'
      }
      await loadList()
    } catch (error) {
      if (selected === device.code) report(error)
    } finally {
      submit.disabled = false
    }
  }

  const history = element('ul')
  history.className = 'history'
  for (const record of device.records) {
    const result = record.status === 'ok' ? '正常' : '异常'
    history.append(element('li', [record.time, result, record.note].filter(Boolean).join(' · ')))
  }
  if (!device.records.length) history.append(element('li', '暂无巡检记录'))
  detail.replaceChildren(element('h2', device.name),
    element('p', `${device.ip} · ${device.model} · ${device.location} · ${labels[device.status]}`),
    form, element('h2', '巡检历史'), history)
}

search.addEventListener('input', () => void loadList())
detail.append(element('p', '选择一台设备查看详情和巡检记录。'))
void loadList()
