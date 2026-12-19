# 发布验收（1.6.3，2026-12-19）

1.6.3 随 GitHub Release 发布，通过 BRAT 从 `TheodorePeng/obsidian-attachments-library-peng` 安装或更新。

本轮未部署到任何 Vault，也未做 Obsidian 内的真实界面点击验收；新增行为由自动化测试覆盖。1.6.2 的发布流水线记录见 [acceptance-1.6.2-2026-11-14.md](acceptance-1.6.2-2026-11-14.md)。

## 变更范围

- **阅读视图右键删除受管附件**：桌面端 Markdown 阅读视图中，右键点击受管本地图片可选择 **Attachments library: delete attachment and metadata…**，复用原有删除预览与确认流程；通过渲染后的资源地址校验目标，关联变化时拒绝执行。
- **阅读视图删除安全检查修复**：`assertCleanEditors` 在阅读视图读取 `getViewData()` 而非隐藏编辑器的旧缓冲区，并在插件自身写入后最多等待 500ms 让视图同步；真实未保存编辑仍立即阻止。
- 配套测试：`tests/image-isolation.test.ts`、`tests/deletions.test.ts`；README 补充右键删除说明并更新版本号。

## 自动化证据

| 命令 | 结果 |
| --- | --- |
| `npm run lint` | 通过，0 problems |
| `CI=true npm run test` | 通过，39 个测试文件、372 项测试 |
| `npm run test:coverage` | 通过，阈值门禁（90%）满足 |
| `node --experimental-strip-types --test tests/*.acceptance.mjs` | 通过，4 个脚本共 57 项测试 |
| `npm run build` | 通过，`tsc -noEmit -skipLibCheck` 与 esbuild 生产构建均无错误 |
| `git diff --check` | 通过 |

覆盖率：Statements 95.43% / Branches 90.08% / Functions 93.95% / Lines 99.01%。

## 构建产物一致性

| 资产 | 大小 | SHA-256 |
| --- | --- | --- |
| `main.js` | 731272 字节 | `f874c4fd811042198fa45b707939fdf0f57fe94a97d199e94111325046b0cde0` |
| `manifest.json` | 283 字节 | `a0ad80d221fc0e033cd7cfdbef998698b4f9bce739cd43c4dd44a6fc5897d887` |
| `styles.css` | 11563 字节 | `e20af92ac791e54bde79cf0396a859a9ab13418e558dbe4e31f42c4db83e7f34` |

`main.js` 不入库，仅作为 Release asset 上传；发布后用 `brat_release_guard.py verify --version 1.6.3` 复核，要求 `status: verified` 且三个 asset 与本地文件 SHA-256 逐字节相同。

## 兼容性与边界

- `minAppVersion` 保持 `1.13.1`；升级不需要迁移设置或数据，`data.json` 由 Obsidian 与 BRAT 保留。
- 右键菜单仅在桌面端阅读视图启用；实时预览继续使用原生文件菜单中已有的同名入口。移动端不提供该右键入口。
- 本轮未部署到任何 Vault，未触碰主 Vault 或测试 Vault。
