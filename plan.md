# HyperCube4D Web — 技术栈与架构规划

基于经典 [MagicCube4D](https://superliminal.com/cube/) 的现代 Web 版 4D 魔方应用。
核心目标：**用现代 UI/UX、交互式 4D 空间可视化与体系化教学，大幅降低入门门槛，让普通人也能看懂、上手并独立复原 4D 魔方。**

> 仓库中的 `magiccube4d/`（原版 Java 源码）与 `tools/bake/`（离线烘焙工具）仅作为谜题几何生成与算法校验基准保留；烘焙产物位于 `data/puzzles/`（18 个 `.mc4d` + `index.json`）与 `data/vectors/`（5 份 Java 标准答案测试向量）。

---

## 1. 技术栈决策

| 层级 | 选型 | 说明与取舍 |
|---|---|---|
| **构建工具** | **Vite 6** | 极速 HMR、原生支持 `.glsl` 资源导入、零后端纯静态打包，适配 Cloudflare Pages / Vercel / GitHub Pages |
| **语言** | **TypeScript 5 (strict)** | 强类型约束 4D 矩阵、贴片/块索引、教学步骤状态机与公式数据结构 |
| **UI 框架** | **React 19** | 承载现代 HUD、教学侧栏、公式沙盒、寻块雷达、谜题选择器与设置面板 |
| **样式与组件** | **Tailwind CSS v4 + Radix UI (shadcn/ui) + Lucide Icons** | 暗色/亮色主题、毛玻璃浮层、无障碍快捷键与弹层，保证现代质感 |
| **状态管理** | **Zustand** | 极轻且支持在 React 外部（如 Three.js 渲染循环、快捷键/手势处理器）直接无损耗读写，作为引擎与 UI 的桥接层 |
| **3D / 4D 渲染** | **Three.js (WebGL2) + 自定义 GLSL 着色器** | 核心魔方采用“单静态 BufferGeometry + 4D 顶点着色器 + 每贴片 RGBA8 DataTexture”方案（不强绑 R3F，避免高频动画进入 React 协调器）；教学所需的 3D 轮换箭头、幽灵预览、外框脉冲高亮直接用 Three.js 叠加渲染 |
| **国际化 (i18n)** | **i18next + react-i18next** | 首批支持 `zh-CN`（简体中文）与 `en-US`（英文）；支持 UI 文案与教学课程/公式说明的双语分包按需加载，自动跟随浏览器语言并允许随时切换 |
| **持久化与分享** | **IndexedDB (`idb-keyval`) + `lz-string`** | IndexedDB 保存多谜题自动存档、书签、成绩、课程进度与偏好设置；`lz-string` 用于 P2 的残局/公式 URL 编码分享 |
| **输入交互** | **原生 Pointer Events API** | 统一处理鼠标、Mac 触控板（双指旋转/捏合缩放）与触屏手势 |
| **测试验证** | **Vitest** (+ 后续 Playwright) | 在 Node 环境毫秒级跑通 `engine/` 与 `data/vectors/*.json` 的数学级一致性测试；Playwright 负责核心交互与视觉回归 |
| **音效** | **暂不引入** | P0/P1 聚焦视觉、手感与教学闭环，音效留待后续按需扩展 |

---

## 2. 目录与分层架构

```text
4dcube/
├── data/
│   ├── puzzles/          # 离线烘焙的 18 个 .mc4d 与 index.json（构建时复制到 public/puzzles/）
│   └── vectors/          # 原版 Java 扭转与投影标准答案（Vitest 回归测试数据源）
├── docs/
│   └── spec-p0-p1.md     # P0 & P1 详细产品规格
├── magiccube4d/          # 原版 Java 参考源码（只读）
├── tools/bake/           # Java 烘焙脚本（输出至 data/）
└── web/                  # Web 前端工程根目录（Vite + React + TS）
    ├── public/
    │   └── puzzles/      # 静态谜题文件（按需 fetch，2^4 约 58KB，3^4 约 110KB）
    └── src/
        ├── engine/           # 纯 TS 4D 逻辑引擎（零 DOM / React / Three 依赖）
        │   ├── math4d.ts         # 4×4 矩阵、4D 旋转、4D→3D 投影
        │   ├── mc4dLoader.ts     # .mc4d 二进制解析器
        │   ├── puzzleDef.ts      # 切片成员、扭转置换、胞体邻接与缓存
        │   ├── puzzleState.ts    # 状态机、扭转、撤销/重做、打乱、判解、书签
        │   ├── pieceAnalysis.ts  # 1/2/3/4 色块识别、寻块定位、阶段完成度统计
        │   └── diffEngine.ts     # 公式执行前后状态对比、轮换环(Cycle)与朝向翻转提取
        ├── renderer/         # 独立 Three.js 渲染与交互层（rAF 驱动）
        │   ├── cubeShader.ts     # 4D 收缩/扭转/旋转/胞体剔除/投影/过滤半透明着色器
        │   ├── cubeScene.ts      # 静态网格、状态纹理、扭转动画队列、4D 视角插值
        │   ├── overlays.ts       # 悬停/拖拽幽灵轨迹、公式 3D 轮换箭头、寻块脉冲高亮
        │   └── controller.ts     # 3D/4D 拖拽旋转、以指针为中心缩放、贴片拾取与拖拽扭转
        ├── tutorial/         # 数据驱动的教学引擎与课程内容
        │   ├── schema.ts         # 课程、步骤触发条件、公式卡片、微关卡残局类型定义
        │   ├── runner.ts         # 教学步骤推进、条件检测、自动演示与复位控制
        │   ├── curriculum.ts     # 2D→3D→4D 导览、操作上手、2^4 入门、3^4 完整解法
        │   ├── formulas.ts       # 常用公式库（带步法序列、标签与目标块标注）
        │   └── drills.ts         # 专项残局微练习生成器/预设库
        ├── i18n/             # 国际化配置与语言包
        │   ├── index.ts          # i18next 初始化、语言检测与持久化
        │   └── locales/
        │       ├── zh-CN/        # common.json, puzzle.json, tutorial.json, formulas.json
        │       └── en-US/        # common.json, puzzle.json, tutorial.json, formulas.json
        ├── store/            # Zustand 状态管理（应用状态、视觉设置、过滤器、教学状态）
        ├── storage/          # IndexedDB 封装（存档、成绩、课程进度、设置）
        └── ui/               # React 界面组件
            ├── layout/           # 顶栏 HUD、响应式侧栏容器
            ├── canvas/           # Canvas 宿主、左下角 8 胞体导航、层选择器
            ├── tools/            # 块类型过滤器、寻块雷达、打乱/书签菜单
            ├── learn/            # 教学引导卡片、维度演示、公式沙盒(Before/After)、残局面板
            └── modals/           # 谜题选择器、设置面板、完成结算卡片、帮助与署名
```

---

## 3. 核心工程原则

1. **引擎与原版 100% 数学一致**
   - `engine/` 不依赖任何浏览器 API，通过 Vitest 直接加载 `data/vectors/*.json`，校验 5 个代表性谜题（含 $2^4, 3^4, 4^4$、正五胞体、五角双棱柱）的 40 步多层扭转状态与 CPU 投影坐标，误差阈值 `< 1e-6`。
2. **渲染零 React 重渲染开销**
   - `renderer/` 独立持有 `requestAnimationFrame` 循环；`puzzleState` 在发出指令瞬间即更新逻辑状态，渲染层通过动画队列平滑追赶；状态纹理仅在贴片颜色、高亮或过滤掩码变化时上传 GPU。
3. **i18n 与内容数据解耦**
   - 所有 UI 字符串、谜题名称、课程正文、公式解释均使用稳定的 i18n key，**不在逻辑层硬编码中文或英文**。教学步骤使用结构化数据（步法序列 + 触发条件 + i18n key），确保中英文共享同一套交互逻辑与校验。
4. **首屏轻量化**
   - `data/puzzles/` 总计约 7.6 MB（其中 120 胞体独占 4 MB），构建时放到静态目录按需 `fetch`，首次打开默认加载入门谜题（$2^4$ 58 KB 或 $3^4$ 110 KB），保证秒开。

---

## 4. 里程碑路线图

- **P0 — 现代 4D 魔方核心体验（能玩、看懂、不劝退）**
  - Web 引擎与 Java 向量全量通过、4D WebGL2 渲染、拖拽扭转 + 悬停预览、8 胞体一键切中心、按块类型过滤、寻块雷达、书签与自动存档、中英双语 i18n、现代暗/亮主题与色盲/符号辅助。
- **P1 — 交互式教学与公式系统（真正教会解 4D 魔方）**
  - 2D→3D→4D 互动空间导览、3 步操作上手、阶梯式课程（$2^4$ → $3^4$ 单胞体 → $3^4$ 全复原）、3D→4D 知识迁移讲解、公式沙盒（Before/After 一键对比 + 3D 空间轮换箭头 + 单步/慢放/反向）、专项残局微练习（Micro-Drills）。
- **P2 — 进阶复原效率与社区传播**
  - Setup Move 录制与一键自动逆序（共轭辅助）、可视化宏录制与内置宏库、启发式“下一步提示”教练模式、原版 `.log` 导入导出、残局/回放 URL 短链分享。

> 详细产品规格见 [docs/spec-p0-p1.md](file:///Users/lizhuo/owork/4dcube/docs/spec-p0-p1.md)。

---

## 5. 署名与协议

谜题几何定义与原版算法参考 Melinda Green 与 Don Hatch 创作的 [MagicCube4D](https://superliminal.com/cube/)，将在应用“关于/帮助”页面完整保留署名。
