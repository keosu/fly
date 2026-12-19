# NEON RUSH · 十二个世界

[在线游玩](https://keosu.github.io/fly/) · [直接选关](https://keosu.github.io/fly/?worlds) · [极光过山车](https://keosu.github.io/fly/?world=aurora) · [海底漫游](https://keosu.github.io/fly/?world=wreck&tour) · [土星飞行](https://keosu.github.io/fly/?world=saturn)

![世界选择](docs/worlds.webp)

## 安装和全屏

用手机或电脑打开[线上版本](https://keosu.github.io/fly/)。Chrome 或 Edge 可点右上角下载图标安装，支持全屏的浏览器可用四角图标进入或退出全屏。iPhone、iPad 请在 Safari 的分享菜单中选择「添加到主屏幕」，如有「作为网页 App 打开」请开启。部分设备会保留系统状态栏或手势条。

首次打开请保持联网，等待约 32 MB 的游戏素材缓存完成。安装后从应用图标打开会直接进入选关页。浏览器保留网站缓存时可以离线游玩，手机遥控的在线配对仍需联网。更新后请关闭全部游戏窗口再打开。

## 本地启动

使用 Node.js 22 或更新版本。从项目目录启动游戏，默认地址为 [http://localhost:4173](http://localhost:4173)。端口由环境变量 `PORT` 指定。浏览器需要支持 WebGL 2。模型、地形、字体和解码器都保存在本地。

```sh
npm ci
npm start
```

## 怎么玩

点击顶部地球图标「选择世界」查看十二个关卡，也可以在首页按左右键切换。点击左下角模式按钮或按上下键，在挑战与漫游之间切换。两个跑酷世界的第二种玩法为无尽模式。全部关卡可直接进入。

| 世界 | 玩法 | 素材与路线 |
| --- | --- | --- |
| 01 星环都市 | 400 米跑酷 | 星环高架、原创赛博城市 |
| 02 东京暮光 | 600 米跑酷 | 新宿 12 栋实景楼宇和东京塔 |
| 03 赤岩峡谷 | 飞机 | 沿科罗拉多大峡谷飞行 |
| 04 珊瑚花园 | 潜艇 | 鱼群、水母与珊瑚 |
| 05 雪峰之巅 | 飞机 | 阿尔卑斯山勃朗峰地区 |
| 06 幽蓝沉船 | 潜艇 | 沿 Robert Gaskin 沉船绕行，再从船体上方掠过 |
| 07 翡翠环礁 | 飞机 | 波拉波拉岛与潟湖 |
| 08 近地轨道 | 飞船 | 空间站、哈勃和韦布望远镜 |
| 09 土星之环 | 飞船 | 卡西尼号、行星环与小行星群 |
| 10 熔金飞索 | 过山车 | 落日峡湾、陡降、垂直环 |
| 11 极光回旋 | 过山车 | 冰原、极光、连续螺旋翻滚 |
| 12 星核风暴 | 过山车 | 霓虹城、发光隧道和连续倒悬 |

- **跑酷**。左右键变道，上键跳跃，下键滑铲。收集晶体，避开路障，跑到目标距离。
- **飞行与潜航**。沿预设航线自动向前。每按一次方向键，载具向相应方向移动一档。根据下方箭头调整位置，穿过 14 个光环中的至少 7 个并到达终点即可通关。避开红色无人机、水雷和小行星。初始有 3 格护盾，每次碰撞损失 1 格，每连续穿过 5 环恢复 1 格。航程后半段失败可从中点继续。漫游模式取消障碍和光环，降低速度，方便观景。尺度、速度、位置和颜色为游戏设计。
- **过山车**。车厢沿轨道自动前进，在倒计时圈结束前按提示方向操作，第一下计分。18 次中答对 9 次即可过关。漫游模式无提示，仍可控制侧倾、抬头和低头。含高速翻转，容易晕动时建议选择其他世界。
- **通用**。支持方向键、WASD 或手指滑动。按空格开始、暂停、继续、重试或进入下一世界。每关的最佳成绩与通关标记保存在当前浏览器。
- **手机遥控**。电脑和手机连接同一局域网，在电脑游戏页点击「手机遥控」。有多个网卡时选择与手机同网段的地址。用手机浏览器扫码，手机上即可选关、切换模式、开始和操控。暂停或结束时，按遥控下键返回首页。每个页面配对一部手机，遥控断线时自动暂停。

GitHub Pages 版在点击「手机遥控」时连接 PeerJS 公共信令服务，通过 Google STUN 辅助建立 WebRTC 连接，按键通过设备间的数据通道传输。请将两台设备接到同一 Wi-Fi 并保持页面打开。配对需要网络可访问这些服务，访客网络和企业网络可能会阻止直连。请勿分享二维码或配对链接。

本地版使用局域网 WebSocket 配对，无需公共信令服务。服务器监听所有 IPv4 网卡。临时配对链接仅供可信任的局域网使用。若手机连接失败，请检查设备间能否互访、路由器访客隔离以及 Windows 专用网络防火墙设置。

## 发布到 GitHub Pages

`main` 存放源码，`gh-pages` 存放静态站点。安装依赖后执行 `npm run build` 生成 `dist/`，执行 `npm run deploy` 构建并推送到 origin 的 `gh-pages` 分支。GitHub Pages 的发布来源应设为该分支的根目录。仅推送 `main` 不会自动发布。静态版使用相对路径，可部署在子目录下。

## 素材

完整链接和许可见 [场景来源](public/credits.html)。从游戏内选关面板右下角也可进入。

- 东京楼宇来自日本国土交通省 Project PLATEAU，东京塔改编自 libraz 的 [Tokyo Night Flight](https://github.com/libraz/tokyo-nightflight)。
- 真实地形使用 Mapzen Terrain Tiles 的高程数据和 Sentinel-2 影像。Contains modified Copernicus Sentinel data 2023, 2024, 2025.
- Poly Haven 提供 CC0 天空、岩石与地表材质。WebGL Aquarium 提供鱼群、海草与水下遗迹，许可见 [aquarium-LICENSE.txt](public/aquarium-LICENSE.txt)。
- NASA Scientific Visualization Studio 的 Deep Star Maps 2020 提供银河与星图。
- [Robert Gaskin Wreck](https://github.com/thousand-islands-shipwrecks/robert-gaskin) 的船体与贴图转换后继续使用 CC BY-SA 4.0。
- [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) 提供航天器与小行星模型。场景中的航天器位置与距离为虚构。
- Three.js 及其 GLTFLoader 和 DRACOLoader（MIT），Google Draco（Apache 2.0），Fontsource Orbitron 和 Exo 2、ws、qrcode。第三方库许可见文件头、public/draco-LICENSE.txt 和对应 npm 包。

## 开发与测试

`npm test` 验证跑酷、碰撞、5 公里连续跑动、七条航线的穿环、护盾和漫游，以及三条过山车轨道和方向提示。启动服务后，可运行下列 Microsoft Edge 浏览器测试。测试与服务使用相同的 PORT 环境变量。

- `npm run build` 后执行 `npm run test:pages`，验证静态子目录部署、WebRTC 配对、应用清单与断网启动。设置 `GAME_URL=https://keosu.github.io/fly/` 后，`test:pages` 和 `test:worlds` 可直接测试线上站点。
- `node tools/app-test.js` 验证手机全屏、滑动答题、暂停、横竖屏切换与潜艇碰撞。
- `npm run test:browser` 测试扫码配对所用链接、遥控、断线、跑酷和重新开始。
- `npm run test:worlds` 逐关测试加载、开始、四向控制与暂停，保存游戏截图。
- `npm run test:mission` 用独立手机页面实际遥控完成峡谷航线并进入下一关，约需一分钟。

无需 Python 即可运行游戏。重建素材时，可用 `tools/assets.py` 下载模型、`node tools/wreck.js` 转换沉船、`tools/terrain.py` 生成地形、`tools/plateau.py` 提取东京建筑、`tools/sky.py` 生成星空或附加 `--sunset` 生成夕阳。生成关卡截图后 `tools/previews.py` 输出选关缩略图。用 `tools/satellite.py` 拼接卫星影像，`tools/scans.py` 打包模型和星空，`tools/caustics.py` 生成水下光斑，`tools/icons.py` 输出安装图标。以上脚本用到 requests、Pillow、OpenCV、NumPy、DracoPy、rasterio 和 OpenEXR。
