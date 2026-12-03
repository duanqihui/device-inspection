/**
 * 数据库层
 *
 * 用的是 Node 24 自带的 node:sqlite 模块，不需要安装任何数据库软件，
 * 数据存在项目根目录的 inspection.db 文件里。
 *
 * 想清空数据：先停掉服务（Ctrl+C），再删掉 inspection.db，然后重新启动。
 * （Windows 上服务运行时文件被占用，是删不掉的）
 */
const fs = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')

// 允许用环境变量指定数据库位置，主要给自动化测试用（每次跑测试用临时库）
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'inspection.db')

// 是否首次启动：看文件存不存在，而不是看表里有没有数据。
// 用「设备数为 0」判断的话，用户把演示数据删光后重启就会重复插种子数据，
// 而且新设备 id 已经不是 1/2 了，种子记录会撞上外键约束直接崩溃。
const isFirstRun = !fs.existsSync(DB_PATH)

const db = new DatabaseSync(DB_PATH)

// SQLite 默认不启用外键约束，ON DELETE CASCADE 不会生效，必须手动打开
db.exec('PRAGMA foreign_keys = ON')

// 建表。IF NOT EXISTS 保证重复启动不会报错
db.exec(`
  CREATE TABLE IF NOT EXISTS devices (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    ip         TEXT NOT NULL,
    model      TEXT,
    vlan       TEXT,
    location   TEXT,
    status     TEXT NOT NULL DEFAULT 'online',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS records (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id  INTEGER NOT NULL,
    result     TEXT NOT NULL,
    note       TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE
  );
`)

// 首次启动塞几条示例数据，打开页面就能看到效果
if (isFirstRun) {
  const now = new Date().toISOString()

  const seedDevices = [
    ['一号厂房3楼南网1', '10.0.0.11', 'S5500V3-28PS-SI', '3100', '一号厂房3楼弱电间', 'online'],
    ['一号厂房3楼北POE', '10.0.0.12', 'S5500V3-54PS-SI', '3100', '一号厂房3楼北弱电间', 'abnormal'],
    ['一号厂房4楼南POE', '10.0.0.13', 'S5500V3-28PS-SI', '3100', '一号厂房4楼南弱电间', 'online'],
    ['二号厂房3楼西南网', '10.0.0.21', 'S5135S-24T4X-EI-Q', '3100', '二号厂房机房', 'offline'],
    ['机房核心交换机', '10.0.0.254', 'S7506', '3100', '主机房', 'online']
  ]

  // 整段包在事务里：中途出错就全部回滚，不会留下半套数据
  db.exec('BEGIN')

  try {
    const insertDevice = db.prepare(`
      INSERT INTO devices (name, ip, model, vlan, location, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)

    // 用真实返回的自增 id，不能写死 1 和 2
    const ids = seedDevices.map(row => Number(insertDevice.run(...row, now).lastInsertRowid))

    const insertRecord = db.prepare(`
      INSERT INTO records (device_id, result, note, created_at) VALUES (?, ?, ?, ?)
    `)

    insertRecord.run(ids[0], 'normal', '端口状态正常，风扇无异响', now)
    insertRecord.run(ids[1], 'abnormal', 'GE1/0/12 端口指示灯异常，待更换模块', now)

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

module.exports = db
