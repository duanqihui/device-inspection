// 用独立的临时数据库检查 PHP 接口和小程序 JS，不需要安装第三方依赖。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { setTimeout: delay } = require('node:timers/promises')

const root = path.resolve(__dirname, '../..')
const localPhp = path.join(root, '.php-runtime', 'php', 'php.exe')
const php = process.env.PHP_EXE || (fs.existsSync(localPhp) ? localPhp : 'php')

async function getFreePort() {
  const probe = net.createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()))
  return port
}

function loadPage(pagePath) {
  let definition
  global.Page = (page) => { definition = page }
  require(pagePath)
  delete global.Page
  return Object.assign({}, definition, {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  })
}

async function main() {
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const dataDir = path.resolve(root, 'inspect-php/data')
  fs.mkdirSync(dataDir, { recursive: true })
  const temporary = fs.mkdtempSync(path.join(dataDir, '.smoke-'))
  const env = { ...process.env, INSPECT_DB_PATH: path.join(temporary, 'smoke.sqlite') }
  const args = ['-S', `127.0.0.1:${port}`, '-t', 'inspect-php', 'inspect-php/router.php']
  let processError
  let serverOutput = ''
  const server = spawn(php, args, { cwd: root, env, windowsHide: true })
  const finished = new Promise((resolve) => server.once('close', resolve))
  server.on('error', (error) => { processError = error })
  server.stderr.on('data', (chunk) => { serverOutput += chunk })

  const url = (relative) => baseUrl + relative
  const get = (relative) => fetch(url(relative))
  const post = (body, type = 'application/json') => fetch(url('/api/record_add.php'), {
    method: 'POST', headers: { 'Content-Type': type }, body
  })

  try {
    for (let attempt = 0; ; attempt++) {
      if (processError) throw processError
      if (server.exitCode !== null) throw new Error('PHP 服务提前退出')
      let response
      try {
        response = await get('/')
      } catch (error) {
        if (attempt >= 30) throw error
        await delay(100)
        continue
      }
      assert.equal(response.status, 200)
      assert.match(await response.text(), /设备台账（4 台）/)
      break
    }

    let response = await get('/api/devices.php')
    assert.equal(response.status, 200)
    const list = await response.json()
    assert.equal(list.length, 4)
    assert.equal(list.find((row) => row.id === 'DEMO-02').status, 'warn')

    response = await get('/api/device.php?code=DEMO-02')
    assert.equal(response.status, 200)
    assert.equal((await response.json()).records.length, 1)
    response = await post(JSON.stringify({ deviceCode: 'DEMO-02', status: 'ok', note: '测试复查正常' }))
    assert.equal(response.status, 201)
    const saved = await response.json()
    assert.equal(saved.deviceStatus, 'online')
    const detail = await (await get('/api/device.php?code=DEMO-02')).json()
    assert.equal(detail.records[0].id, saved.id)
    assert.equal(detail.status, 'online')
    assert.equal(detail.records[0].note, '测试复查正常')

    assert.equal((await post('{')).status, 400)
    assert.equal((await post('{"deviceCode":[],"status":"ok"}')).status, 400)
    assert.equal((await post('{"deviceCode":"DEMO-02","status":"invalid"}')).status, 400)
    assert.equal((await post('{"deviceCode":"DEMO-02","status":"ok","note":{}}')).status, 400)
    assert.equal((await post('{"deviceCode":"DEMO-99","status":"ok"}')).status, 404)
    assert.equal((await post('{}', 'text/plain')).status, 415)
    assert.equal((await post(JSON.stringify({ note: 'x'.repeat(4200) }))).status, 413)
    assert.equal((await get('/api/device.php?code=DEMO-99')).status, 404)
    assert.equal((await get('/api/record_add.php')).status, 405)
    assert.equal((await get('/data/inspect.db')).status, 404)
    assert.equal((await get('/delete.php?code=DEMO-02')).status, 404)
    assert.equal((await (await get('/api/device.php?code=DEMO-02')).json()).records.length, 2)
    console.log('PHP：测试页、列表、详情、提交更新与错误处理通过')

    const app = path.join(root, 'mp-device-check')
    require(path.join(app, 'utils/config.js')).baseUrl = baseUrl
    let offline = false
    let stopped = false
    let submitted = 0
    let target
    global.wx = {
      request(options) {
        if (options.method === 'POST') submitted++
        if (offline) { options.fail(new Error('模拟断网')); return }
        const settings = { method: options.method, headers: options.header }
        if (options.data) settings.body = JSON.stringify(options.data)
        fetch(options.url, settings).then(async (reply) => {
          options.success({ statusCode: reply.status, data: await reply.json() })
        }, options.fail)
      },
      stopPullDownRefresh() { stopped = true },
      navigateTo(options) { target = options.url },
      showToast() {}
    }

    const home = loadPage(path.join(app, 'pages/index/index.js'))
    await home.onShow()
    assert.equal(home.data.source, 'api')
    assert.equal(home.data.stats.online, 3)
    home.onSearch({ detail: { value: '192.0.2.12' } })
    assert.deepEqual(home.data.list.map((item) => item.id), ['DEMO-02'])
    home.goDetail({ currentTarget: { dataset: { id: 'DEMO-02' } } })
    assert.equal(target, '/pages/detail/detail?id=DEMO-02')

    const page = loadPage(path.join(app, 'pages/detail/detail.js'))
    await page.onLoad({ id: 'DEMO-02' })
    assert.equal(page.data.records.length, 2)
    await page.onCheck({ currentTarget: { dataset: { status: 'bad' } } })
    assert.equal(page.data.records.length, 3)
    assert.equal(page.data.device.status, 'warn')
    assert.equal(submitted, 1)
    await home.onShow()
    assert.equal(home.data.stats.online, 2)
    assert.equal(home.data.list[0].status, 'warn')
    await home.onPullDownRefresh()
    assert.equal(stopped, true)
    await page.onLoad({ id: 'DEMO-99' })
    assert.equal(page.data.device, null)
    assert.match(page.data.error, /找不到/)

    const warn = console.warn
    try {
      console.warn = () => {}
      offline = true
      await home.onShow()
      assert.equal(home.data.source, 'mock')
      await page.onLoad({ id: 'DEMO-02' })
      assert.equal(page.data.source, 'mock')
      await page.onCheck({ currentTarget: { dataset: { status: 'ok' } } })
      assert.equal(submitted, 1)
    } finally {
      console.warn = warn
      delete global.wx
    }
    console.log('小程序 JS：搜索、提交后刷新、未找到设备及离线只读通过（模拟微信接口）')
  } catch (error) {
    console.error(serverOutput.trim())
    throw error
  } finally {
    if (server.exitCode === null) server.kill()
    await finished
    fs.rmSync(temporary, { recursive: true, force: true })
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
