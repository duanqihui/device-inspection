/**
 * 数据库层
 *
 * 用的是 Node 24 自带的 node:sqlite 模块，不需要安装任何数据库软件，
 * 数据存在项目根目录的 inspection.db 文件里，删掉这个文件就等于清空数据。
 */
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')

const DB_PATH = path.join(__dirname, '..', 'inspection.db')
const db = new DatabaseSync(DB_PATH)

// SQLite 默认不启用外键约束，ON DELETE CASCADE 不会生效，必须手动打开
db.exec('PRAGMA foreign_keys = ON')

// 启动时建表。IF NOT EXISTS 保证重复启动不会报错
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

// 第一次启动时塞几条示例数据，打开页面就能看到效果
const { total } = db.prepare('SELECT COUNT(*) AS total FROM devices').get()

if (total === 0) {
  const insert = db.prepare(`
    INSERT INTO devices (name, ip, model, vlan, location, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  const now = new Date().toISOString()
  const seedDevices = [
    ['一号厂房3楼南网1', '10.0.0.11', 'S5500V3-28PS-SI', '3100', '一号厂房3楼弱电间', 'online'],
    ['一号厂房3楼北POE', '10.0.0.12', 'S5500V3-54PS-SI', '3100', '一号厂房3楼北弱电间', 'abnormal'],
    ['一号厂房4楼南POE', '10.0.0.13', 'S5500V3-28PS-SI', '3100', '一号厂房4楼南弱电间', 'online'],
    ['二号厂房3楼西南网', '10.0.0.21', 'S5135S-24T4X-EI-Q', '3100', '二号厂房机房', 'offline'],
    ['机房核心交换机', '10.0.0.254', 'S7506', '3100', '主机房', 'online']
  ]

  for (const row of seedDevices) {
    insert.run(...row, now)
  }

  // 给第一台设备补两条巡检记录
  const insertRecord = db.prepare(`
    INSERT INTO records (device_id, result, note, created_at) VALUES (?, ?, ?, ?)
  `)
  insertRecord.run(1, 'normal', '端口状态正常，风扇无异响', now)
  insertRecord.run(2, 'abnormal', 'GE1/0/12 端口指示灯异常，待更换模块', now)
}

module.exports = db
