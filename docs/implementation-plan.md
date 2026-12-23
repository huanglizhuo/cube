# HyperCube4D Web — 详细实现计划（P0 + P1）

本实现计划基于 [plan.md](file:///Users/lizhuo/owork/4dcube/plan.md) 与 [docs/spec-p0-p1.md](file:///Users/lizhuo/owork/4dcube/docs/spec-p0-p1.md)，采用**分阶段交付 + 严格门禁验证**策略。所有代码实现委托子代理（Gemini Helium）完成，协调者负责每个阶段的自动化测试、构建与浏览器实测验证。

---

## 里程碑总览

| 阶段 | 范围 | 核心交付物 | 验证门禁 |
|---|---|---|---|
| **M1** | 工程脚手架 + 纯 TS 4D 引擎 | `web/` 初始化、`engine/*`、`data/vectors/` 回归测试 | `tsc --noEmit` + `vitest` 全绿（5 份 Java 向量 100% 匹配） |
| **M2** | Three.js WebGL2 4D 渲染与交互 | `renderer/*`（着色器、单网格渲染、拾取、拖拽扭转、8 胞体旋转） | `tsc` + `vite build` + 浏览器实测渲染与扭转流畅 |
| **M3** | P0 完整 UI/UX、工具、持久化与 i18n | HUD、8 胞体导航、块过滤、寻块雷达、书签、IndexedDB、中/英 i18n | `vitest` + `vite build` + 浏览器全流程交互验收 |
| **M4** | P1 空间导览 + 公式沙盒（前后对比） | 4 步 2D→3D→4D 导览、公式库、Before/After 对比、3D 轮换箭头、步进/跟着练 | 公式数学效应 Vitest 校验 + 浏览器实测前后对比与动画 |
| **M5** | P1 阶梯课程（5 模块）+ 专项残局 | `tutorial/*`、5 大模块双语课程、交互校验、残局微练习 | 每课演示/残局解法 Vitest 自动通关校验 + 浏览器实测 |
| **M6** | 最终整合验收与打磨 | 跨主题/双语/响应式复检、性能与边界修复 | 全套测试 + 生产构建 + 浏览器截图终验 |

---

## 各阶段详细规格

### M1：工程脚手架 + 纯 TS 4D 引擎（`web/src/engine/`）
1. **工程初始化（pnpm）**：
   - 创建 `web/`（Vite 6 + React 19 + TypeScript strict + Tailwind CSS v4 + Three.js + Zustand + i18next + react-i18next + idb-keyval + lucide-react + Vitest）。
   - 将 `data/puzzles/*` 同步至 `web/public/puzzles/`（在 `package.json` 中提供 sync 脚本或在 `web/public/puzzles/` 放置静态副本）。
2. **`.mc4d` v1 二进制解析（`mc4dLoader.ts`）**：
   - 严格按照 `tools/bake/src/com/superliminal/magiccube4d/Bake.java` 的小端序格式解析：
     - Magic `"MC4D"`, `u32 version(1)`, `str schlafli`, `f64 edgeLength`, `u32 nFaces, nStickers, nVerts, nGrips, nCubies, fullScramble`, `f32 circumRadius, inRadius`, `faceCenters(nFaces*4 f32)`, `faceNormals(nFaces*4 f64)`, `face2OppositeFace(i32[])`, `faceColors(nFaces*3 f32)`, `cutStart`, `cutOffsets`, `sticker2face`, `sticker2cubie`, `stickerCenters(nStickers*4 f64)`, `stickerPolyStart`, `polyVertStart`, `polyVerts`, `polyGrip`, `vertRel(nVerts*4 f32)`, `vertSticker`, `grip2face`, `gripDims`, `orders`, `gripCenters(nGrips*4 f32)`, `gripMatsFlat(nGrips*16 f64)`, `nicePoints(f32[])`。
3. **4D 数学与投影（`math4d.ts`, `puzzleDef.ts`）**：
   - 4×4 行向量矩阵乘法、4D 旋转生成、绕指定 grip 轴插值旋转矩阵（与原版 MC4D `gripUsefulMats` 一致）。
   - 切片归属计算、扭转置换计算与缓存、胞体邻接表、CPU 版 4D→3D 投影（含 `faceShrink`, `stickerShrink`, `eyeW` 与 4D 胞体背面剔除）。
4. **状态机、块分析与差异引擎（`puzzleState.ts`, `pieceAnalysis.ts`, `diffEngine.ts`）**：
   - `PuzzleState`：状态数组、历史栈（撤销/重做）、分级打乱（3 步 / 10 步 / `fullScramble`）、判解、书签（最多 5 个，回滚可撤销）。
   - `pieceAnalysis.ts`：自动将 cubie 按颜色数分为 1/2/3/4 色块；统计各阶段归位数量与百分比；按所选颜色集合检索匹配块及所在胞体。
   - `diffEngine.ts`：对比任意两个状态（Before / After），精确提取受影响的 cubie、位置轮换环（Cycles，如 3-cycle）与原地朝向变化（Twist/Flip）。
5. **M1 测试套件**：
   - 遍历 `data/vectors/` 全部 5 份 JSON：逐步校验 40 步随机多层扭转结果 100% 相等；校验 `rest` 与 `twist` 两帧的可见贴片集合 100% 相同、3D 投影顶点误差 `< 1e-5`。
   - 覆盖 `PuzzleState`、`pieceAnalysis`、`diffEngine` 单元测试。

---

### M2：Three.js WebGL2 4D 渲染器与交互（`web/src/renderer/`）
1. **自定义 4D 着色器（`cubeShader.ts`）**：
   - 静态 `BufferGeometry` 携带顶点属性：贴片索引、胞体中心、贴片中心、相对顶点、法线信息。
   - 每贴片状态存入一张 `RGBA8 DataTexture`（颜色索引/RGB、高亮/脉冲标志、过滤透明度、参与当前扭转标记）。
   - 顶点着色器按管线执行：`贴片收缩 → 胞体收缩 → 扭转矩阵(仅切片内) → 4D 视角矩阵 → 4D 胞体剔除 → 4D→3D 透视投影`。
   - 支持符号/数字贴片叠加（通过纹理图集或 canvas 纹理叠加在贴片中心，按需开启）。
2. **场景与动画队列（`cubeScene.ts`）**：
   - 独立 `requestAnimationFrame` 循环，不触发 React 重渲染。
   - 扭转动画队列：逻辑状态立即更新，视觉动画平滑追赶；支持教学慢放/标准/极速三档速度。
   - 4D 视角平滑插值：点击 8 胞体导航器时，自动计算最小 4D 旋转把目标胞体拉至中心。
   - 取景自动适配：按最大外接半径定焦，旋转与侧栏滑出（水平偏移让位）时不跳动。
3. **3D 视觉叠加层（`overlays.ts`）**：
   - 悬停扭转弧形方向箭头；
   - 拖拽扭转半透明幽灵预览；
   - 寻块雷达脉冲高亮；
   - 公式沙盒 3D 空间轮换曲线箭头（连接 Before→After 块中心）。
4. **交互控制器（`controller.ts`）**：
   - 空白处左键/单指拖拽 = 3D 旋转（带惯性）；右键或 Shift+左键 = 4D 旋转；滚轮/捏合 = 以指针为中心缩放。
   - 贴片拾取（按当前投影与过滤掩码）：左键顺转、右键反转；在贴片上按下拖动超过 `16px` 触发直接拖拽扭转（松手确认，拖回或 Esc 取消）。

---

### M3：P0 完整 UI/UX、工具集、持久化与 i18n
1. **国际化（`web/src/i18n/`）**：
   - `i18next` + `react-i18next`，`zh-CN` 与 `en-US` 双语完整字典（`common`, `puzzle`, `tutorial`, `formulas`）。
2. **状态与持久化（`store/`, `storage/`）**：
   - Zustand 管理当前谜题、视图设置、块过滤、寻块选择、模式（Free/Learn/Formulas）、计时器、主题、配色（默认 / Okabe-Ito 色弱 / 符号叠加）。
   - IndexedDB 按谜题保存进度、历史、书签、个人最佳成绩、课程进度与偏好设置。
3. **现代 HUD 与工具组件（`web/src/ui/`）**：
   - Top HUD：谜题选择器（按家族分组 + 新手推荐徽章）、模式切换、阶段进度胶囊、打乱/重置菜单（带 6 秒可撤销 Toast）、撤销/重做、书签弹窗、语言/主题切换、设置抽屉。
   - 左下角 8 胞体导航器 + 视角复位。
   - 底部 Action Dock：层选择按钮（同步数字键 `1-7`）、块类型过滤器（全部/2色/3色/4色/仅未归位）、寻块雷达（颜色芯片 + 一键聚焦到该块）。
   - 复原结算卡片 & 不可扭转轻量提示气泡。

---

### M4：P1 2D→3D→4D 空间导览 + 公式沙盒（Before/After 对比）
1. **4 步交互式空间导览（`ui/learn/OnboardingTour.tsx`）**：
   - Step 1：3D 魔方→2D 施莱格尔图交互滑块演示；
   - Step 2：4D→3D 类比高亮（中心胞体 / 6 外围胞体 / 隐藏第 8 胞体）；
   - Step 3：引导点击第 8 胞体色块将其拉至中心；
   - Step 4：引导完成 1 次高亮贴片扭转并撤销。
2. **公式库与沙盒（`tutorial/formulas.ts`, `ui/learn/FormulaSandbox.tsx`）**：
   - 精选 $2^4$ 与 $3^4$ 核心公式（覆盖 2 色/3 色/4 色块的轮换与翻色及 3D 迁移公式），全部由 `diffEngine` 自动化测试校验数学效应。
   - **Before / After 一键对比开关** + 自动差异聚焦（非相关块半透明）+ **3D 空间轮换箭头** + 自动生成的中文/英文变化摘要。
   - 交互式步进播放器：播放/暂停、单步进退、0.5x 慢放、逆公式一键切换、**跟着练（Follow-along）**模式。

---

### M5：P1 阶梯课程体系（5 大模块）+ 专项残局微练习
1. **教学引擎（`tutorial/schema.ts`, `tutorial/runner.ts`）**：
   - 支持结构化课程定义：目标谜题、初始状态（通过逆步法生成）、自动过滤器/高亮配置、目标校验谓词、演示步法序列。
2. **5 大模块双语课程（`tutorial/curriculum.ts`）**：
   - 模块 1：基础操作与 4 种块结构；
   - 模块 2：$2^4$ 快速通关；
   - 模块 3：$3^4$ 第一阶段 — 2 色棱块；
   - 模块 4：$3^4$ 第二阶段 — 3 色面角（含 3D 公式迁移）；
   - 模块 5：$3^4$ 终局 — 4 色超角。
   - 每步支持“重置本步”与“观看演示（慢放）”。
3. **专项残局微练习（`tutorial/drills.ts`, `ui/learn/DrillsPanel.tsx`）**：
   - 覆盖各阶段典型残局（支持随机颜色/方位变体），提供“提示对应公式”与“一键演示解法”，记录通关状态。

---

### M6：最终整合验收与打磨
- 全量执行 `tsc --noEmit`、`vitest run`、`vite build`；
- 在真实浏览器中验证桌面与窄屏布局、中/英双语切换、暗/亮主题、色弱/符号模式、自由模式全工具、导览、公式沙盒前后对比、课程与残局通关闭环。
