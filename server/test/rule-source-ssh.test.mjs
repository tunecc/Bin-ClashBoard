import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bin-clashboard-rule-source-ssh-'))
const dbPath = path.join(tempDir, 'zashboard.sqlite')

process.env.ZASHBOARD_DB_PATH = dbPath
delete process.env.ZASHBOARD_OPENWRT_SSH_HOST
delete process.env.ZASHBOARD_OPENWRT_SSH_PORT
delete process.env.ZASHBOARD_OPENWRT_SSH_USER
delete process.env.ZASHBOARD_OPENWRT_SSH_USERNAME
delete process.env.ZASHBOARD_OPENWRT_SSH_PASSWORD
delete process.env.ZASHBOARD_RULE_SOURCE_PLUGIN

const serverModuleUrl = new URL(`./../index.mjs?test=${Date.now()}`, import.meta.url)
const {
  RULE_SOURCE_DETECT_FAILED_CODE,
  RULE_SOURCE_SSH_REQUIRED_CODE,
  app,
  assertRuleSourceReadyForSyncForTesting,
  readActiveBackendConfigForTesting,
  readOpenWrtRuleSourceSshConfigForTesting,
  readSnapshot,
  replaceSnapshot,
  saveOpenWrtRuleSourceSshConfigForTesting,
  shutdownServer,
} = await import(serverModuleUrl.href)

after(async () => {
  await shutdownServer().catch(() => {})
  await fs.rm(tempDir, { recursive: true, force: true })
})

const listen = (server) =>
  new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })

const createBackend = (uuid, overrides = {}) => ({
  uuid,
  protocol: 'http',
  host: '192.168.8.2',
  port: '9090',
  secondaryPath: '',
  password: 'controller-secret',
  label: uuid,
  disableUpgradeCore: false,
  ruleSourcePlugin: 'auto',
  ruleSourceSshPort: '22',
  ruleSourceSshUsername: 'root',
  ruleSourceSshPassword: '',
  ...overrides,
})

test('saves rule source SSH config to a specific backend by uuid', () => {
  replaceSnapshot({
    'setup/active-uuid': 'b1',
    'setup/api-list': JSON.stringify([createBackend('b1'), createBackend('b2')]),
  })

  const saved = saveOpenWrtRuleSourceSshConfigForTesting(
    {
      host: '192.168.8.2',
      port: 2222,
      username: 'admin',
      password: 'ssh-secret',
      plugin: 'nikki',
    },
    { backendUuid: 'b2' },
  )

  assert.equal(saved.uuid, 'b2')
  const backends = JSON.parse(readSnapshot()['setup/api-list'])
  const b1 = backends.find((backend) => backend.uuid === 'b1')
  const b2 = backends.find((backend) => backend.uuid === 'b2')

  assert.equal(b1.ruleSourceSshPassword, '')
  assert.equal(b2.ruleSourceSshPassword, 'ssh-secret')
  assert.equal(b2.ruleSourceSshPort, '2222')
  assert.equal(b2.ruleSourceSshUsername, 'admin')
  assert.equal(b2.ruleSourcePlugin, 'nikki')
})

test('PUT /api/openwrt-rule-source/config persists and upserts the target backend', async () => {
  replaceSnapshot({
    'setup/active-uuid': 'b1',
    'setup/api-list': JSON.stringify([createBackend('b1')]),
  })

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))

  try {
    const port = server.address().port
    const response = await fetch(`http://127.0.0.1:${port}/api/openwrt-rule-source/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        backendUuid: 'b-new',
        backend: createBackend('b-new', { host: '192.168.8.3', port: '9091' }),
        config: {
          host: '192.168.8.3',
          port: '2200',
          username: 'root',
          password: 'new-ssh-secret',
          plugin: 'openclash',
        },
      }),
    })

    assert.equal(response.status, 200)
    const payload = await response.json()
    assert.equal(payload.ok, true)
    assert.equal(payload.backendUuid, 'b-new')
    assert.equal(payload.config.configured, true)
    assert.equal(payload.config.plugin, 'openclash')
    assert.equal(payload.config.password, 'new-ssh-secret')

    const backends = JSON.parse(readSnapshot()['setup/api-list'])
    const savedBackend = backends.find((backend) => backend.uuid === 'b-new')
    assert.ok(savedBackend)
    assert.equal(savedBackend.ruleSourceSshPassword, 'new-ssh-secret')
    assert.equal(savedBackend.ruleSourceSshPort, '2200')
    assert.equal(savedBackend.ruleSourcePlugin, 'openclash')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('reads active backend SSH config when legacy backend port is a number', () => {
  replaceSnapshot({
    'setup/active-uuid': 'b-numeric',
    'setup/api-list': JSON.stringify([
      createBackend('b-numeric', {
        port: 9090,
        ruleSourceSshPort: 2201,
        ruleSourceSshUsername: 'admin',
        ruleSourceSshPassword: 'numeric-port-secret',
        ruleSourcePlugin: 'nikki',
      }),
    ]),
  })

  const backend = readActiveBackendConfigForTesting()
  assert.equal(backend?.uuid, 'b-numeric')

  const config = readOpenWrtRuleSourceSshConfigForTesting()
  assert.deepEqual(config, {
    host: '192.168.8.2',
    port: 2201,
    username: 'admin',
    password: 'numeric-port-secret',
    plugin: 'nikki',
    configured: true,
  })
})

test('distinguishes missing SSH config from SSH detection failure', async () => {
  replaceSnapshot({
    'setup/active-uuid': 'b1',
    'setup/api-list': JSON.stringify([createBackend('b1')]),
  })

  await assert.rejects(
    () => assertRuleSourceReadyForSyncForTesting(),
    (error) => {
      assert.equal(error.code, RULE_SOURCE_SSH_REQUIRED_CODE)
      assert.match(error.message, /规则源同步需要先配置 SSH 账号和密码/)
      return true
    },
  )

  replaceSnapshot({
    'setup/active-uuid': 'b1',
    'setup/api-list': JSON.stringify([
      createBackend('b1', {
        host: '127.0.0.1',
        port: 1,
        ruleSourceSshPort: '1',
        ruleSourceSshUsername: 'root',
        ruleSourceSshPassword: 'wrong-secret',
        ruleSourcePlugin: 'nikki',
      }),
    ]),
  })

  await assert.rejects(
    () => assertRuleSourceReadyForSyncForTesting(),
    (error) => {
      assert.equal(error.code, RULE_SOURCE_DETECT_FAILED_CODE)
      assert.match(error.message, /规则源检测失败/)
      assert.doesNotMatch(error.message, /规则源同步需要先配置 SSH 账号和密码/)
      assert.ok(error.detail)
      return true
    },
  )
})
