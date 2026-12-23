# 发布验收（1.6.4，2026-12-23）

1.6.4 随 GitHub Release 发布，通过 BRAT 从 `TheodorePeng/obsidian-attachments-library-peng` 安装或更新。

本轮未部署到任何 Vault，也未做 Obsidian 内的真实界面点击验收；新增行为由自动化测试覆盖。1.6.3 的发布记录见 [acceptance-1.6.3-2026-12-19.md](acceptance-1.6.3-2026-12-19.md)。

## 变更范围

- **使用统计刷新合并**：`metadataCache.resolved`、`vault.modify` 与不合格附件的 `vault.create` 不再逐条排队 `refreshUsage()`，改为 `scheduleUsageRefresh()` 的 100ms 延迟单次刷新；已有刷新在排队时只保留一个待执行刷新，避免同步或批量导入时反复全库刷新。卸载插件时清理尚未触发的定时器，刷新执行前等待 `ready` 初始化完成。
- 符合条件且开启自动创建的附件创建路径保持不变：仍先创建索引，再立即刷新。
- 删除、重命名、属性保存、命令与维护操作（含 `Rebuild reference index`）仍走原有的立即队列，不受防抖影响。
- 配套测试：`tests/main.test.ts` 新增 “coalesces metadata notifications while the refresh waits behind earlier work”，并调整既有 modify 用例以推进防抖计时器。

## 自动化证据

| 命令 | 结果 |
| --- | --- |
| `npm run lint` | 通过，0 problems |
| `CI=true npm run test` | 通过，39 个测试文件、373 项测试 |
| `npm run test:coverage` | 通过，阈值门禁（90%）满足 |
| `node --experimental-strip-types --test tests/*.acceptance.mjs` | 通过，4 个脚本共 57 项测试 |
| `npm run build` | 通过，`tsc -noEmit -skipLibCheck` 与 esbuild 生产构建均无错误 |
| `git diff --check` | 通过 |

覆盖率：Statements 95.44% / Branches 90.05% / Functions 93.96% / Lines 99.01%。

## 构建产物一致性

| 资产 | 大小 | SHA-256 |
| --- | --- | --- |
| `main.js` | 731860 字节 | `f3553164958e55abdc25b246e0d8d0d21cae791af901ca378dc52213fc63bd69` |
| `manifest.json` | 283 字节 | `43bebaf652625ff9d3755bab0b4595d757a0d659e2f588b261126f86158995aa` |
| `styles.css` | 11563 字节 | `e20af92ac791e54bde79cf0396a859a9ab13418e558dbe4e31f42c4db83e7f34` |

`main.js` 不入库，仅作为 Release asset 上传；发布后用 `brat_release_guard.py verify --version 1.6.4` 复核，要求 `status: verified` 且三个 asset 与本地文件 SHA-256 逐字节相同。

## 兼容性与边界

- `minAppVersion` 保持 `1.13.1`；升级不需要迁移设置或数据，`data.json` 由 Obsidian 与 BRAT 保留。
- 防抖只影响元数据与文件变动触发的刷新调度；插件停用或卸载后不会再有延迟刷新触发。
- 本轮未部署到任何 Vault，未触碰主 Vault 或测试 Vault。
