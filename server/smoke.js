import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const child = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: '0', INSPECTION_WEB_DB: ':memory:' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const closed = once(child, 'close')
try {
  const [output] = await Promise.race([
    once(child.stdout, 'data'),
    closed.then(() => { throw new Error('Web Server failed to start') }),
  ])
  const address = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
  assert.ok(address)
  const get = (path) => fetch(address + path)
  const home = await get('/')
  assert.equal(home.status, 200)
  const html = await home.text()
  assert.match(html, /设备巡检/)
  for (const [, asset] of html.matchAll(/(?:src|href)="(\/assets\/[^" ]+)"/g)) {
    assert.equal((await get(asset)).status, 200)
  }
  assert.match(html, /\/assets\/[^" ]+\.js/)
  const search = await (await get('/api/devices?keyword=192.0.2.12')).json()
  assert.deepEqual(search.devices.map(({ code }) => code), ['DEMO-02'])
  const post = (status) => fetch(address + '/api/devices/DEMO-02/records', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, note: '复查正常' }),
  })
  assert.equal((await post('invalid')).status, 400)
  assert.equal((await post('ok')).status, 201)
  const detail = await (await get('/api/devices/DEMO-02')).json()
  assert.equal(detail.status, 'online')
  assert.equal(detail.records[0].note, '复查正常')
  assert.equal((await get('/api/devices/DEMO-99')).status, 404)
  console.log('网页资源、搜索、详情和巡检提交通过')
} finally {
  if (child.exitCode === null) child.kill()
  await closed
}
