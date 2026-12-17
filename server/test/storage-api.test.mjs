import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bin-clashboard-storage-api-'))
const dbPath = path.join(tempDir, 'zashboard.sqlite')

process.env.ZASHBOARD_DB_PATH = dbPath
delete process.env.ZASHBOARD_OPENWRT_SSH_HOST
delete process.env.ZASHBOARD_OPENWRT_SSH_PORT
delete process.env.ZASHBOARD_OPENWRT_SSH_USER
delete process.env.ZASHBOARD_OPENWRT_SSH_USERNAME
delete process.env.ZASHBOARD_OPENWRT_SSH_PASSWORD
delete process.env.ZASHBOARD_RULE_SOURCE_PLUGIN

const serverModuleUrl = new URL(`./../index.mjs?test=${Date.now()}`, import.meta.url)
const { app, db, readSnapshot, replaceSnapshot, shutdownServer } = await import(
  serverModuleUrl.href
)

after(async () => {
  await shutdownServer().catch(() => {})
  await fs.rm(tempDir, { recursive: true, force: true })
})

const listen = (server) =>
  new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })

const seedServerOwnedRows = () => {
  db.prepare(
    `INSERT INTO app_storage (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
  ).run('rule-provider-cache/source-metadata', '{"source":"server"}')
  db.prepare(
    `INSERT INTO app_storage (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
  ).run('__background_image__', 'data:image/png;base64,server-image')
}

const readRow = (key) => db.prepare('SELECT value FROM app_storage WHERE key = ?').get(key)?.value

test('PUT /api/storage replaces only managed keys and preserves server-owned rows', async () => {
  seedServerOwnedRows()
  replaceSnapshot({
    'config/old-setting': 'old',
    'setup/api-list': '[]',
    'config/table-sorting': '[]',
  })

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const port = server.address().port

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/storage`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entries: {
          'config/table-sorting': JSON.stringify([{ id: 'dlSpeed', desc: true }]),
          'config/provider-proxy-category-feature-enabled': 'false',
          'config/independent-latency-test': 'false',
          'setup/active-uuid': 'b1',
          'rule-provider-cache/source-metadata': '{"source":"injected"}',
          'evil/key': 'injected',
        },
      }),
    })

    assert.equal(response.status, 200)
    const payload = await response.json()
    assert.equal(payload.ok, true)
    assert.equal(payload.count, 4)

    const snapshot = readSnapshot()
    assert.equal(snapshot['config/table-sorting'], JSON.stringify([{ id: 'dlSpeed', desc: true }]))
    assert.equal(snapshot['config/provider-proxy-category-feature-enabled'], 'false')
    assert.equal(snapshot['config/independent-latency-test'], 'false')
    assert.equal(snapshot['setup/active-uuid'], 'b1')
    assert.equal('config/old-setting' in snapshot, false)
    assert.equal('setup/api-list' in snapshot, false)
    assert.equal('evil/key' in snapshot, false)

    assert.equal(snapshot['rule-provider-cache/source-metadata'], '{"source":"server"}')
    assert.equal(readRow('rule-provider-cache/source-metadata'), '{"source":"server"}')
    assert.equal(readRow('__background_image__'), 'data:image/png;base64,server-image')

    const getResponse = await fetch(`http://127.0.0.1:${port}/api/storage`)
    assert.equal(getResponse.status, 200)
    const getPayload = await getResponse.json()
    assert.equal(getPayload.entries['config/independent-latency-test'], 'false')
    assert.equal('__background_image__' in getPayload.entries, false)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('replaceSnapshot ignores non-managed entries and keeps other storage rows', () => {
  seedServerOwnedRows()
  replaceSnapshot({ 'config/default-theme': 'dark' })

  const count = replaceSnapshot({
    'config/default-theme': 'light',
    'config/table-sorting': '[]',
    'rule-provider-cache/source-metadata': '{"source":"injected"}',
  })

  assert.equal(count, 2)
  const snapshot = readSnapshot()
  assert.equal(snapshot['config/default-theme'], 'light')
  assert.equal(snapshot['config/table-sorting'], '[]')
  assert.equal(snapshot['rule-provider-cache/source-metadata'], '{"source":"server"}')
  assert.equal(readRow('__background_image__'), 'data:image/png;base64,server-image')
  assert.equal('evil/key' in snapshot, false)
})
