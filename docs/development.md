# 开发指南

需要 Node.js 22 或更新版本。

```sh
npm ci
npm start   # http://localhost:4173，端口由 PORT 指定
npm test    # 单元测试，无需启动服务
```

## 目录

| 目录 | 内容 |
| --- | --- |
| `public/` | 原样发布到站点根目录。`index.html` 是游戏，`pad.html` 是遥控器，`credits.html` 是素材来源 |
| `public/assets/` | `models` 模型，`textures` 材质，`skies` 天空，`terrain` 地形，`cities` 城市数据与远景，`previews` 选关缩略图 |
| `src/rules/` | `levels.js` 是关卡表、飞行与过山车规则，`race.js` 是跑酷规则，`surf.js` 是冲浪规则 |
| `src/engine/` | `scene.js` 切关与渲染，`mesh.js` 几何体与合批，`environment.js` 天空与资源释放，`assets.js` 素材路径 |
| `src/worlds/` | `run` 跑酷，`voyage` 飞行、潜航与太空，`coaster` 过山车，`surf` 冲浪，`shared` 共用的飞鸟与天气 |
| `src/remote/` | `host.js` 主机端，`pad.js` 手机端，`channel.js` 连接，`tilt.js` 体感算法 |
| `src/app/` | `install.js` 安装与全屏，`landscape.js` 横屏，`sound.js` 音效 |
| `server/` | 本地静态服务和 WebSocket 配对 |
| `scripts/` | `build.js` 生成 `dist/`，`vendor.js` 列出取自 npm 的浏览器文件，`static.js` 是共用的静态文件响应，`sw-template.js` 是离线缓存模板 |
| `tests/` | `unit/` 单元测试，`browser/` 浏览器测试，截图输出到 `output/`（不提交） |
| `tools/` | 素材处理脚本。`sources/` 存中间素材，`cache/` 存下载缓存（不提交） |

本地服务与 `dist/` 使用同一套网址：`public/` 在根目录，源码在 `src/`，第三方库在 `vendor/`。Three.js 及其加载器直接取自 npm，源码里写 `three` 或 `three/addons/...`。需要新的 npm 浏览器文件时，在 `scripts/vendor.js` 登记一次即可。

素材路径用 `asset('models/rock.glb')` 或 `imageMap('textures/caustic')`，相对 `public/assets/`。

## 新增世界

1. 在 `src/rules/levels.js` 登记关卡。ID 确定后不要改，最佳成绩和通关标记依赖它。
2. 在 `src/worlds/` 对应目录实现画面，导出 `prepare(level)`，返回 `{ draw, dispose }`，再在 `src/engine/scene.js` 的 `select()` 接入。
3. 添加缩略图 `public/assets/previews/<id>.webp`，更新选关文案和测试中写死的数量。
4. 把素材来源写进 `public/credits.html`。

## 测试

`npm test` 验证跑酷、碰撞、5 公里连续跑动、七条航线的穿环、护盾和漫游，三条过山车轨道和方向提示，以及冲浪的离散转向、护盾、冲刺和 24 片随机海域能否通过。启动服务后，可运行下列 Microsoft Edge 浏览器测试。测试与服务使用相同的 PORT 环境变量。

- `npm run build` 后执行 `npm run test:pages`，验证静态子目录部署、WebRTC 配对、应用清单与断网启动。设置 `GAME_URL=https://keosu.github.io/fly/` 后，`test:pages` 和 `test:worlds` 可直接测试线上站点。
- `npm run test:app` 验证手机全屏、滑动答题、暂停、横竖屏切换与潜艇碰撞。
- `npm run test:pad` 使用两个页面验证拒绝权限后滑动、横屏切换、模拟四向倾斜、校准和暂停。也可指定 `GAME_URL` 连接线上站点。
- `npm run test:browser` 测试扫码配对所用链接、遥控、断线、跑酷和重新开始。
- `npm run test:worlds` 逐关测试加载、开始、四向控制与暂停，保存游戏截图。
- `npm run test:mission` 用独立手机页面实际遥控完成峡谷航线并进入下一关，约需一分钟。
- `npm run test:links` 验证直达关卡和选关页的链接。

单独检查某几关时运行 `node tests/browser/worlds.js shanghai surf`。查看沿途画面时设置 `FRAMES=0.15,0.5,0.9` 并运行 `node tests/browser/samples.js surf`，加上 `MOBILE=1` 使用手机尺寸。

## 发布到 GitHub Pages

`main` 存放源码，`gh-pages` 存放静态站点。安装依赖后执行 `npm run build` 生成 `dist/`，执行 `npm run deploy` 构建并推送到 origin 的 `gh-pages` 分支。GitHub Pages 的发布来源应设为该分支的根目录。仅推送 `main` 不会自动发布。静态版使用相对路径，可部署在子目录下。
