# NEON RUSH · AI 接手指南

这是一个面向电脑和手机的中文 3D 游戏。原生 JavaScript ES 模块 + Three.js + WebGL 2，支持 GitHub Pages、PWA 离线游玩和手机扫码遥控。用户重视精细的科幻场景、不同世界的视觉与玩法差异，以及简单可靠的四向操作。

## 冷启动

1. 在仓库根目录执行 `git status -sb` 和 `git log -1 --oneline`，区分已有改动和本次工作。当前实现以源码为准。
2. 按任务查下方文件表。玩法和安装说明见 [README.md](README.md)，关卡顺序、ID 和目标见 [src/rules/levels.js](src/rules/levels.js)，目录职责见 [docs/development.md](docs/development.md)，实际脚本见 [package.json](package.json)。
3. 使用 Node.js 22+。首次安装或锁文件变化时执行 `npm ci`。已有依赖时可直接运行后两条命令。

```powershell
npm ci
npm test
npm start
```

访问 [本地游戏](http://localhost:4173/)。保持服务运行，在另一个终端跑浏览器测试。端口占用时，在两个终端都设置 `$env:PORT='4174'`。本地服务还负责映射 Three.js、字体和 WebSocket，直接打开 HTML 会缺少这些依赖。

| 快速定位 | 地址后缀 |
| --- | --- |
| 打开选关页 | `?worlds` |
| 上海、深圳、北京 | `?world=shanghai`、`?world=shenzhen`、`?world=beijing` |
| 峡谷挑战、沉船漫游、极光过山车 | `?world=canyon`、`?world=wreck&tour`、`?world=aurora` |
| 冲浪挑战、无尽冲浪 | `?world=surf`、`?world=surf&tour` |

## 改哪里

下表路径相对 `src/`，网页和样式在 `public/`。当前有 16 个世界，分为 5 条跑道、7 条飞行或潜航路线、3 条过山车轨道和 1 片冲浪海域。

| 任务 | 入口与职责 |
| --- | --- |
| 界面、输入、状态 | `main.js`、`public/index.html`、`public/styles/style.css`。键盘、滑动、遥控汇入 `input()`，`setState()` 切换 menu、run、pause、over，`hud()` 和 `remoteInfo()` 共用 `guidance()` |
| 规则与计分 | `rules/race.js` 的 Race 管理三车道、碰撞、磁吸和提示。`rules/levels.js` 的 Voyage 管理光环、护盾和中点续玩，Ride 管理过山车动作判定 |
| 通用渲染 | `engine/scene.js` 负责切关、分辨率和辉光，`engine/mesh.js` 提供几何体及合批，`engine/environment.js` 管理天空和资源释放，`engine/assets.js` 统一素材路径，`app/sound.js` 负责环境音 |
| 跑酷场景 | 目录 `worlds/run/`。`course.js`、`runner.js`、`items.js`。国内城市实拍远景和 OSM 楼宇在 `city.js`，虚构桥梁、隧道、牌楼和终点在 `city-course.js`，东京在 `tokyo.js` |
| 飞行、潜航、太空 | 目录 `worlds/voyage/`。`voyage.js` 管载具与镜头，`skies.js`、`landmarks.js` 管地形和太空，`ocean.js`、`reef.js` 管海底，`effects.js` 管光环、障碍与尾迹 |
| 过山车和动态景物 | `worlds/coaster/track.js` 生成轨道，`worlds/coaster/coaster.js` 渲染车厢和环境，`worlds/shared/encounters.js` 管飞鸟、蝠鲼、雪和流星 |
| 冲浪 | `rules/surf.js` 是规则（不依赖 Three.js），画面在 `worlds/surf/`。`surf.js` 组装场景与镜头，`water.js` 管波浪和水面，`sky.js` 管四重天色与统一光照，`life.js`、`props.js`、`tube.js`、`finish.js` 管动物、障碍、浪管和终点，`surfer.js`、`spray.js` 管角色和水花，`cinema.js` 是本关专用的 HDR 后期 |
| 手机与安装 | 目录 `remote/`。`host.js` 是主机端，`pad.js`、`tilt.js` 与 `public/pad.html`、`public/styles/pad.css` 是遥控器，`channel.js` 选择连接方式。`app/install.js`、`public/manifest.webmanifest` 管全屏、安装和离线注册 |

## 容易改坏的地方

- **固定横屏**。游戏和遥控器共用 `landscape.css`、`landscape.js`。系统拒绝锁定时，竖向窗口里的画面顺时针转 90°。修改时一起检查画布比例、弹窗、滑动坐标 `localDelta()` 和传感器方向 `sensorAngle()`。
- **体感先回正再触发**。默认 30°，可选 22°、38°。触发后回到校准姿势 10° 内并稳定 125 毫秒才重新解锁。只在游戏进行中发送动作。真机体感优先用 HTTPS，局域网 HTTP 可用点按或滑动。
- **规则与画面同步**。`main.js` 按最长 1/120 秒分步推进。移动障碍的显示和碰撞共用 `hazardPosition()`。调路线时给体感回正留时间，检查提示与碰撞是否一致。
- **冲浪海面**。浪高在 GPU 纹理和 `Swell` 类中各算一遍，参数必须一致，否则物体会悬空或沉没。移动障碍的显示和碰撞共用 `surfPosition()`。首页背景是自动驾驶的演示局，与正式对局分开。画质分档由 `worlds/surf/surf.js` 的 GPU 计时决定。
- **新增世界**。沿用稳定的关卡 ID，记录和通关标记依赖它。同步检查 `levels.js`、场景选择、`public/assets/previews/<id>.webp`、选关文案和测试中写死的数量与卡片序号。切关释放旧场景资源。
- **新增素材**。优先复用许可允许公开发布的资源，来源和改动写入 [public/credits.html](public/credits.html)。按类型放进 `public/assets/` 的子目录，用 `asset()` 或 `imageMap()` 引用。新格式要在 `scripts/static.js` 登记 MIME，新的 npm 浏览器文件在 `scripts/vendor.js` 登记，本地服务、构建和预览服务共用这两处。

## 按改动选测试

浏览器脚本依赖本机 Microsoft Edge 和 `playwright-core`。配对脚本共享系统剪贴板，建议串行跑。传感器事件由测试模拟，汇报时区分模拟结果和真机手感。

| 改动 | 验证方式 |
| --- | --- |
| 规则、轨道、体感算法 | `npm test`，无需启动服务 |
| 单关或所有世界 | `node tests/browser/worlds.js shanghai reef` 或 `npm run test:worlds`，截图在 `tests/output/` |
| 冲浪规则与画面 | `node --test tests/unit/surf.test.js`，再用 `$env:FRAMES='0.04,0.24,0.35,0.63,0.98'` 运行 `node tests/browser/samples.js surf` |
| 沿途画面 | 设置 `$env:FRAMES='0.15,0.5,0.9'` 后运行 `node tests/browser/samples.js shenzhen aurora`。脚本会注入进度，适合看画面，通关另测 |
| 手机布局、全屏、深链接 | `npm run test:app`、`npm run test:links` |
| 遥控、断线、体感、整关 | `npm run test:browser`、`npm run test:pad`、`npm run test:mission` |
| Pages、WebRTC 和离线 | 先 `npm run build`，再 `npm run test:pages`。测试自启静态预览，配对需要联网 |

## 本地与发布

- 本地 `server/index.js` 提供 `/pad` 和 `/socket`。静态构建给两个页面注入 `data-pages`，通过 `pad.html`、PeerJS 信令和 WebRTC 直连。改配对逻辑时两条路径都要验证。
- `scripts/build.js` 每次重建 `dist/`，复制依赖并根据资源内容和 `scripts/sw-template.js` 生成 `sw.js`。直接改源码或模板，避免修改生成物。旧缓存可能持续到所有游戏和遥控窗口关闭。
- [源码仓库](https://github.com/keosu/fly) 的 `main` 存源码，`gh-pages` 存静态站点。仅推送 `main` 不会更新线上游戏。用户要求发布时，核对目标分支和提交内容，推送源码后执行 `npm run deploy`，等待 Pages 部署完成。
- 验证[线上站点](https://keosu.github.io/fly/)时设置 `$env:GAME_URL='https://keosu.github.io/fly/'`，保留末尾斜杠。`test:pages`、`test:pad`、`test:worlds` 和 `npm run test:app` 支持该变量。回到本地测试前用 `Remove-Item Env:GAME_URL` 清除。
