# proxy-latency-history Specification

## Purpose
TBD - created by archiving change fix-latency-history-bucket. Update Purpose after archive.

## Requirements

### Requirement: 延迟历史写入与读取使用同一分桶规则

系统 SHALL 在独立延迟测试开启且内核不是 sing-box、并传入 `groupName` 时，将批量测速结果写入节点 `extra[getTestUrl(groupName)].history`，与界面读取延迟历史的分桶规则一致；未传入 `groupName`、独立延迟测试关闭或内核为 sing-box 时 SHALL 写入原有默认节点 `history`。

#### Scenario: 独立延迟测试开启且传入分组名

- **WHEN** 独立延迟测试开启、内核不是 sing-box，且对策略组节点批量测速时传入 `groupName`
- **THEN** 成功结果或 `NOT_CONNECTED` 失败结果写入该节点 `extra[getTestUrl(groupName)].history`
- **AND** 不写入节点默认 `history`

#### Scenario: 独立延迟测试关闭

- **WHEN** 独立延迟测试关闭时对任意分组节点批量测速
- **THEN** 结果写入节点默认 `history`，与原有行为一致

#### Scenario: 内核为 sing-box

- **WHEN** 内核为 sing-box 且传入 `groupName`
- **THEN** 结果写入节点默认 `history`，与界面读取回退行为一致

### Requirement: 自定义规则参数批量测速按展示分组写入

自定义规则参数的批量测速 SHALL 按界面 `LatencyTag` 使用的分组语义分桶写入：组选项使用该策略组名作为 `groupName` 写入 `extra[testUrl].history`，节点选项不传 `groupName` 写入默认历史；同一 URL 下不同展示分组 MUST 分开处理。

#### Scenario: 组选项与节点选项使用相同测试 URL

- **WHEN** 批量测速同时包含组选项和节点选项，且两者 `getTestUrl` 结果相同
- **THEN** 组选项节点结果写入 `extra[url].history`
- **AND** 节点选项结果写入默认 `history`

### Requirement: 延迟历史读取规则保持兼容

`getHistoryByName` SHALL 保持现有读取语义：节点缺失返回空历史，节点无 `extra` 回退到当前节点默认历史，分组桶缺失时创建空桶。

#### Scenario: 节点缺少 extra 字段

- **WHEN** 独立延迟测试开启且传入 `groupName`，但目标节点没有 `extra`
- **THEN** `getHistoryByName` 返回当前节点默认 `history`
- **AND** 不创建 `extra` 分桶

#### Scenario: 分组桶缺失

- **WHEN** 独立延迟测试开启且传入 `groupName`，目标节点存在 `extra` 但没有对应 URL 桶
- **THEN** `getHistoryByName` 创建空的 `extra[url].history` 并返回
