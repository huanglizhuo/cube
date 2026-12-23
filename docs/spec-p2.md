# HyperCube4D Web — P2 产品规格与实现计划

P2 聚焦**进阶复原效率**与**社区传播**，基于已完成的 P0/P1 架构扩展五大核心能力，所有新增 UI 保持中英双语（默认 `zh-CN`）并遵循 `engine/` 纯 TS 零框架依赖原则。

---

## P2 五大核心能力

1. **Setup 录制与一键自动逆序（共轭辅助 `S · A · S⁻¹`）**
   - 解决新手做换位子/共轭操作时忘掉如何退回前置步骤（Setup Moves）导致前功尽弃的痛点。
   - 三阶段状态机：`Idle` → `Recording Setup (S)` → `Applying Action (A)` → 一键平滑播放 `S⁻¹` 自动还原前置步骤。
2. **可视化宏系统（Visual Macros）**
   - 内置常用基础宏库（直接复用经 `diffEngine` 验证的 2c/3c/4c 核心公式）；
   - 支持用户自行录制、命名、删除自定义宏并持久化至 IndexedDB；
   - 悬停/选中宏时在 4D 画布高亮参考贴片，支持一键正向执行或逆向执行（并可无缝配合 Setup 辅助的 `A` 阶段使用）。
3. **启发式「下一步提示」教练模式（Heuristic Coach）**
   - 不做无脑一键作弊，而是识别当前所处复原阶段（$2^4$ 超角 / $3^4$ 的 2 色棱 → 3 色面角 → 4 色超角）；
   - 选出当前最推荐处理的目标未归位块，在 4D 画布上脉冲高亮，并给出：目标块所在胞体与归位目标、一键「聚焦该块」、一键「查看对应公式」，以及一步前瞻启发式建议扭转（若存在可立即增加归位数的扭转）。
4. **原版 MagicCube4D `.log` 导入与导出**
   - 导出兼容 MC4D 文本规范的 `.log` 文件（含 Schläfli 符号、阶数与步法序列）；
   - 支持上传文件或粘贴文本导入 `.log`，自动匹配对应谜题，并可选择直接接管游玩或进入回放模式。
5. **URL 短链分享与沉浸式回放（Share & Replay）**
   - 使用 `lz-string` 将当前谜题与步法序列压缩编码到 URL Hash（`#share=...`），零后端实现残局/公式/完整复原过程分享；
   - 打开分享链接或导入回放时激活底部回放控制条（进度滑块、播放/暂停、单步进退、`0.5× / 1× / 2×` 倍速、一键「从此步接管继续玩」）。

---

## 实现里程碑（M7 – M9）

| 阶段 | 范围 | 核心交付物 | 验证门禁 |
|---|---|---|---|
| **M7** | P2 纯 TS 引擎层 + 测试 | `macroEngine.ts`, `coachEngine.ts`, `logCodec.ts`, `shareCodec.ts` + Vitest 单元测试 | `tsc --noEmit` + `vitest run` 全绿 |
| **M8** | 共轭 Setup + 宏抽屉 + 教练提示 UI | `SetupHelperBar.tsx`, `MacroDrawer.tsx`, `CoachPopover.tsx` + IndexedDB 宏持久化 + 双语词典 | `tsc` + `vitest` + `vite build` + 浏览器实测 |
| **M9** | 分享弹窗 + `.log` 导入导出 + 回放条 + 终验 | `ShareModal.tsx`, `ReplayBar.tsx`, URL `#share=` 自动识别与接管 + 全流程浏览器终验 | `tsc` + `vitest` + `vite build` + 浏览器终验 |
