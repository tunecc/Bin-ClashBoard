import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildMobileProxyRenderItems,
  DEFAULT_PROXY_CARD_MIN_WIDTH,
  getProxyGridColumns,
  migrateProxyCardMinWidth,
} from '../../src/helper/proxyLayout.ts'

test('expands node blocks into mobile proxy cards in order', () => {
  const items = buildMobileProxyRenderItems([
    { type: 'group', key: 'group:Main', name: 'Main' },
    { type: 'nodeBlock', key: 'nodeBlock:HK', names: ['HK', 'US'] },
    { type: 'group', key: 'group:Auto', name: 'Auto' },
  ])

  assert.deepEqual(
    items.map((item) => ({ type: item.type, name: item.name })),
    [
      { type: 'group', name: 'Main' },
      { type: 'nodeGroup', name: 'HK' },
      { type: 'nodeGroup', name: 'US' },
      { type: 'group', name: 'Auto' },
    ],
  )
  assert.equal(new Set(items.map((item) => item.key)).size, items.length)
})

test('computes node grid columns from measured width like upstream', () => {
  assert.equal(getProxyGridColumns(0, 145), 1)
  assert.equal(getProxyGridColumns(297, 145), 1)
  assert.equal(getProxyGridColumns(298, 145), 2)
  assert.equal(getProxyGridColumns(450, 145), 2)
  assert.equal(getProxyGridColumns(451, 145), 3)
})

test('uses 130px as the default minimum card width for 5 columns', () => {
  assert.equal(DEFAULT_PROXY_CARD_MIN_WIDTH, 130)
  assert.equal(getProxyGridColumns(713, DEFAULT_PROXY_CARD_MIN_WIDTH), 5)
  assert.equal(getProxyGridColumns(681, DEFAULT_PROXY_CARD_MIN_WIDTH), 4)
  assert.equal(getProxyGridColumns(682, DEFAULT_PROXY_CARD_MIN_WIDTH), 5)
  assert.equal(getProxyGridColumns(819, DEFAULT_PROXY_CARD_MIN_WIDTH), 5)
  assert.equal(getProxyGridColumns(820, DEFAULT_PROXY_CARD_MIN_WIDTH), 6)
  assert.equal(getProxyGridColumns(0, DEFAULT_PROXY_CARD_MIN_WIDTH), 1)
})

test('keeps manually configured minimum card width', () => {
  assert.equal(getProxyGridColumns(713, 145), 4)
  assert.equal(getProxyGridColumns(757, 145), 5)
})

test('migrates the legacy 145px default once without overwriting custom widths', () => {
  assert.equal(migrateProxyCardMinWidth('145', false), 130)
  assert.equal(migrateProxyCardMinWidth('145', true), null)
  assert.equal(migrateProxyCardMinWidth('160', false), null)
  assert.equal(migrateProxyCardMinWidth('130', false), null)
  assert.equal(migrateProxyCardMinWidth(null, false), null)
})
