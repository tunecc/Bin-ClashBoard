import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildFolderGroups,
  buildProxyRenderItems,
  createBuiltinFolders,
  folderMatchesGroup,
  matchFolderRule,
  matchFolderRules,
} from '../../src/helper/proxyFolders.ts'

const context = {
  groupNames: ['Main', 'HK Manual', 'US Manual', 'JP Auto'],
  groupMembers: {
    Main: ['HK Manual', 'US Manual'],
    'HK Manual': ['HK 01', 'HK 02'],
    'US Manual': ['US 01'],
    'JP Auto': ['JP 01', 'JP 02'],
  },
}

test('builtin folders split strategy and node-only groups', () => {
  const builtin = createBuiltinFolders()
  const strategy = builtin[0]
  const nodes = builtin[1]

  assert.equal(folderMatchesGroup(strategy, 'Main', context), true)
  assert.equal(folderMatchesGroup(strategy, 'HK Manual', context), false)
  assert.equal(folderMatchesGroup(nodes, 'Main', context), false)
  assert.equal(folderMatchesGroup(nodes, 'HK Manual', context), true)
  assert.equal(folderMatchesGroup(nodes, 'JP Auto', context), true)
})

test('nodeOnly requires members and no child group', () => {
  const nodeOnlyContext = {
    groupNames: ['A', 'B'],
    groupMembers: {
      A: ['B', 'node1'],
      B: ['node1'],
    },
  }

  assert.equal(matchFolderRule('A', { type: 'auto', value: 'nodeOnly' }, nodeOnlyContext), false)
  assert.equal(matchFolderRule('A', { type: 'auto', value: 'hasGroup' }, nodeOnlyContext), true)
  assert.equal(matchFolderRule('B', { type: 'auto', value: 'nodeOnly' }, nodeOnlyContext), true)
  assert.equal(matchFolderRule('missing', { type: 'auto', value: 'nodeOnly' }, nodeOnlyContext), false)
})

test('regex, exclude regex and invalid regex', () => {
  const folder = {
    id: 'f1',
    name: 'HK',
    order: 0,
    rules: [
      { type: 'regex', pattern: '^HK' },
      { type: 'excludeRegex', pattern: 'Manual$' },
    ],
    manualIncludes: [],
  }

  assert.equal(folderMatchesGroup(folder, 'HK Manual', context), false)
  assert.equal(folderMatchesGroup(folder, 'HK Auto', context), true)
  assert.equal(folderMatchesGroup(folder, 'US Manual', context), false)
  assert.equal(matchFolderRule('HK', { type: 'regex', pattern: '[' }, context), false)
  assert.equal(matchFolderRule('HK', { type: 'regex', pattern: '' }, context), false)
  assert.equal(
    matchFolderRules('HK Manual', [{ type: 'excludeRegex', pattern: 'Manual' }], context),
    false,
  )
})

test('manual includes union with rules and uncategorized bucket', () => {
  const folder = {
    id: 'f1',
    name: 'Custom',
    order: 0,
    rules: [{ type: 'regex', pattern: '^JP' }],
    manualIncludes: ['HK Manual'],
  }

  assert.equal(folderMatchesGroup(folder, 'JP Auto', context), true)
  assert.equal(folderMatchesGroup(folder, 'HK Manual', context), true)
  assert.equal(folderMatchesGroup(folder, 'Main', context), false)

  const result = buildFolderGroups(context.groupNames, [folder], context.groupMembers)

  assert.deepEqual(result.byFolder.f1, ['HK Manual', 'JP Auto'])
  assert.deepEqual(result.uncategorized, ['Main', 'US Manual'])
})

test('buildFolderGroups handles multiple folders and ordering', () => {
  const builtin = createBuiltinFolders()
  const result = buildFolderGroups(context.groupNames, builtin, context.groupMembers)

  assert.deepEqual(result.byFolder['builtin-strategy'], ['Main'])
  assert.deepEqual(result.byFolder['builtin-nodes'], ['HK Manual', 'US Manual', 'JP Auto'])
  assert.deepEqual(result.uncategorized, [])
})

test('buildProxyRenderItems preserves controller order across policy and node groups', () => {
  const groups = ['Node A', 'Strategy A', 'Node B', 'Strategy B', 'Node C']
  const policyGroups = new Set(['Strategy A', 'Strategy B'])
  const items = buildProxyRenderItems(groups, (name) => policyGroups.has(name))

  assert.deepEqual(
    items.map((item) => (item.type === 'group' ? item.name : item.names[0])),
    ['Node A', 'Strategy A', 'Node B', 'Strategy B', 'Node C'],
  )
  assert.deepEqual(
    items.map((item) => item.type),
    ['nodeBlock', 'group', 'nodeBlock', 'group', 'nodeBlock'],
  )
  assert.deepEqual(
    items.filter((item) => item.type === 'nodeBlock').map((item) => item.names),
    [['Node A'], ['Node B'], ['Node C']],
  )
})
