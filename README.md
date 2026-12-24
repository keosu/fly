# NEON RUSH · 十六个世界

[在线游玩](https://keosu.github.io/fly/) · [直接选关](https://keosu.github.io/fly/?worlds) · [极光过山车](https://keosu.github.io/fly/?world=aurora) · [海底漫游](https://keosu.github.io/fly/?world=wreck&tour) · [土星飞行](https://keosu.github.io/fly/?world=saturn) · [碧海冲浪](https://keosu.github.io/fly/?world=surf)

![世界选择](docs/worlds.webp)

## 安装和全屏

用手机或电脑打开[线上版本](https://keosu.github.io/fly/)。Chrome 或 Edge 可点右上角下载图标安装，支持全屏的浏览器可用四角图标进入或退出全屏。iPhone、iPad 请在 Safari 的分享菜单中选择「添加到主屏幕」，如有「作为网页 App 打开」请开启。部分设备会保留系统状态栏或手势条。

游戏、选关和手机遥控器都使用固定横屏布局。安装版和全屏模式会向系统请求横屏。浏览器拒绝锁屏时，竖向窗口内的画面会顺时针旋转 90°，把手机顶部朝左横握即可。滑动和体感方向也会跟随画面。

首次打开请保持联网，等待约 40 MB 的游戏素材缓存完成。安装后从应用图标打开会直接进入选关页。浏览器保留网站缓存时可以离线游玩，手机遥控的在线配对仍需联网。更新后请关闭所有游戏和遥控器窗口再打开。

## 本地启动

使用 Node.js 22 或更新版本。从项目目录启动游戏，默认地址为 [http://localhost:4173](http://localhost:4173)。端口由环境变量 `PORT` 指定。浏览器需要支持 WebGL 2。模型、地形、字体和解码器都保存在本地。

```sh
npm ci
npm start
```

## 怎么玩

点击顶部地球图标「选择世界」查看十六个关卡，也可以在首页按左右键切换。点击左下角模式按钮或按上下键，在挑战与漫游之间切换。五个跑酷世界和冲浪世界的第二种玩法为无尽模式。全部关卡可直接进入。

| 世界 | 玩法 | 素材与路线 |
| --- | --- | --- |
| 01 [上海夜航](https://keosu.github.io/fly/?world=shanghai) | 400 米跑酷 | 陆家嘴天际线、黄浦江、游船与斜拉桥 |
| 02 [深圳光潮](https://keosu.github.io/fly/?world=shenzhen) | 600 米跑酷 | 福田中心区灯光秀、高架列车和追光隧道 |
| 03 赤岩峡谷 | 飞机 | 沿科罗拉多大峡谷飞行 |
| 04 珊瑚花园 | 潜艇 | 鱼群、蝠鲼、水母与珊瑚 |
| 05 雪峰之巅 | 飞机 | 阿尔卑斯山勃朗峰地区 |
| 06 幽蓝沉船 | 潜艇 | 沿 Robert Gaskin 沉船绕行，再从船体上方掠过 |
| 07 翡翠环礁 | 飞机 | 波拉波拉岛与潟湖 |
| 08 近地轨道 | 飞船 | 空间站、哈勃和韦布望远镜 |
| 09 土星之环 | 飞船 | 卡西尼号、行星环与小行星群 |
| 10 熔金飞索 | 过山车 | 落日峡湾、陡降、垂直环 |
| 11 极光回旋 | 过山车 | 冰原、极光、连续螺旋翻滚 |
| 12 星核风暴 | 过山车 | 霓虹城、发光隧道和连续倒悬 |
| 13 [北京金穹](https://keosu.github.io/fly/?world=beijing) | 520 米跑酷 | 国贸商务区、中国尊、飞檐与灯笼 |
| 14 星环都市 | 400 米跑酷 | 星环高架、原创赛博城市 |
| 15 东京暮光 | 600 米跑酷 | 新宿 12 栋实景楼宇和东京塔 |
| 16 [碧海狂澜](https://keosu.github.io/fly/?world=surf) | 2400 米冲浪 | 晴空、夕阳、雷暴、夜海四重天色，海豚、鲸、虎鲸与巨浪隧道 |

![碧海狂澜](docs/surf.webp)

- **跑酷**。左右键变道，上键跳跃，下键滑铲。收集 5 枚晶体开启 4 秒磁吸，自动收集三条车道的晶体。磁吸期间仍要避开障碍，也不会给下一次磁吸充能。下方箭头会提示当前车道的避障动作。
- **飞行与潜航**。沿预设航线自动向前。七个世界各有一条不同的穿环路线，环间距随航段变化。每按一次方向键，载具向相应方向移动一档。根据下方箭头调整位置，穿过 14 个光环中的至少 7 个并到达终点即可通关。避开红色无人机、水雷和小行星。初始有 3 格护盾，每次碰撞损失 1 格，每连续穿过 5 环恢复 1 格。航程后半段失败可从中点继续。漫游模式取消障碍和光环，降低速度，方便观景。尺度、速度、位置和颜色为游戏设计。
- **过山车**。车厢沿轨道自动前进，在倒计时圈结束前按提示方向操作，第一下计分。18 次中答对 9 次即可过关。漫游模式无提示，仍可控制侧倾、抬头和低头。含高速翻转，容易晕动时建议选择其他世界。
- **冲浪**。海面没有左右边界，冲浪板自动向前。每按一次左键或右键，朝向就向那一侧转一档并保持，共五档，最大 40°。上键腾跃，可越过漂木、木桶、水母和海龟，下键一键回正。避开礁石、海蚀柱、浮标、帆船和鲨鱼，留意海面上的白沫圈，那是座头鲸的落点。初始 3 格护盾，碰撞损失 1 格并短暂无敌。每收集 5 枚晶体触发 4 秒冲刺，期间加速、吸附晶体并可撞穿障碍。冲上带箭头的浪坡会自动腾空。挑战模式冲过 2400 米抵达灯塔即可通关，无尽模式循环四重天色。画面会按显卡负载自动调整倒影和分辨率。
- **通用**。支持方向键、WASD 或手指滑动。按空格开始、暂停、继续、重试或进入下一世界。每关的最佳成绩与通关标记保存在当前浏览器。
- **手机遥控**。电脑和手机连接同一局域网，在电脑游戏页点击「手机遥控」。有多个网卡时选择与手机同网段的地址。用手机浏览器扫码，手机上即可选关、切换模式、开始和操控。暂停或结束时，按遥控下键返回首页。每个页面配对一部手机，遥控断线时自动暂停。

### 手机遥控器

扫码后横握手机，可点「全屏」隐藏浏览器工具栏（需浏览器支持）。左侧显示车道、护盾或得分，右侧金色按键提示下一步方向。

- **点按与滑动**。轻点方向键，或在方向盘内向任一方向滑动。每次滑动只触发一次，滑动起点在按钮上也不会多发按键。
- **体感**。使用线上 HTTPS 版本，点「开启体感」并允许运动与方向传感器权限。把手机保持在舒服的横握角度约半秒，等指示灯变绿。左右倾斜对应左右，向前倾（屏幕上沿下压）对应上，向后仰对应下。
- **幅度与回正**。默认倾斜约 30° 触发一次。圆点变橙后，先回到校准角度 10° 以内，保持约 0.13 秒，重新变绿再做下一次动作。持续倾斜或直接反向甩动不会连发。「幅度」可切换 22°、30°、38° 并自动保存，换握姿可点「校准」。
- **权限与隐私**。选关、暂停、结算时体感不发按键。角度计算只在手机本地进行，手机向主机发送按键，主机回传关卡、进度和提示。局域网 HTTP 地址、没有传感器或未授权时可继续按键和滑动。

![横屏遥控器](docs/pad.webp)

GitHub Pages 版在点击「手机遥控」时连接 PeerJS 公共信令服务，通过 Google STUN 辅助建立 WebRTC 连接，按键通过设备间的数据通道传输。请将两台设备接到同一 Wi-Fi 并保持页面打开。配对需要网络可访问这些服务，访客网络和企业网络可能会阻止直连。请勿分享二维码或配对链接。

本地版使用局域网 WebSocket 配对，无需公共信令服务。服务器监听所有 IPv4 网卡。临时配对链接仅供可信任的局域网使用。若手机连接失败，请检查设备间能否互访、路由器访客隔离以及 Windows 专用网络防火墙设置。

## 发布到 GitHub Pages

`main` 存放源码，`gh-pages` 存放静态站点。安装依赖后执行 `npm run build` 生成 `dist/`，执行 `npm run deploy` 构建并推送到 origin 的 `gh-pages` 分支。GitHub Pages 的发布来源应设为该分支的根目录。仅推送 `main` 不会自动发布。静态版使用相对路径，可部署在子目录下。

## 素材

完整链接和许可见 [场景来源](public/credits.html)。从游戏内选关面板的「场景来源」也可进入。

- 上海、深圳、北京近景使用 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright) 的楼宇轮廓和高度（ODbL 1.0）。高架赛道、桥梁、隧道、牌楼、建筑间距、灯光和交通为游戏设计。三地实拍远景分别来自 Wikimedia Commons 的 King of Hearts、Sparktour（均为 CC BY-SA 4.0）和 N509FZ（CC BY 4.0）。原片链接、修改说明和派生数据下载见[场景来源](https://keosu.github.io/fly/credits.html)。
- 东京楼宇来自日本国土交通省 Project PLATEAU，东京塔改编自 libraz 的 [Tokyo Night Flight](https://github.com/libraz/tokyo-nightflight)。
- 真实地形使用 Mapzen Terrain Tiles 的高程数据和 Sentinel-2 影像。Contains modified Copernicus Sentinel data 2023, 2024, 2025.
- Poly Haven 提供 CC0 天空、岩石与地表材质，以及冲浪世界的浮标、航标、木桶、漂木和帆船。[mint.gg](https://mint.gg/free-3d-models) 提供 CC0 海豚、座头鲸、虎鲸、大白鲨、蝠鲼、飞鱼和海龟，游动动画在着色器中生成。WebGL Aquarium 提供鱼群、海草与水下遗迹，许可见 [aquarium-LICENSE.txt](public/aquarium-LICENSE.txt)。
- NASA Scientific Visualization Studio 的 Deep Star Maps 2020 提供银河与星图。
- [Robert Gaskin Wreck](https://github.com/thousand-islands-shipwrecks/robert-gaskin) 的船体与贴图转换后继续使用 CC BY-SA 4.0。
- [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) 提供航天器与小行星模型。场景中的航天器位置与距离为虚构。
- Three.js 及其 GLTFLoader 和 DRACOLoader（MIT），Google Draco（Apache 2.0），Fontsource Orbitron 和 Exo 2、ws、qrcode。第三方库许可见文件头、public/draco-LICENSE.txt 和对应 npm 包。

## 开发与测试

`npm test` 验证跑酷、碰撞、5 公里连续跑动、七条航线的穿环、护盾和漫游，三条过山车轨道和方向提示，以及冲浪的离散转向、护盾、冲刺和 24 片随机海域能否通过。启动服务后，可运行下列 Microsoft Edge 浏览器测试。测试与服务使用相同的 PORT 环境变量。

- `npm run build` 后执行 `npm run test:pages`，验证静态子目录部署、WebRTC 配对、应用清单与断网启动。设置 `GAME_URL=https://keosu.github.io/fly/` 后，`test:pages` 和 `test:worlds` 可直接测试线上站点。
- `node tools/app-test.js` 验证手机全屏、滑动答题、暂停、横竖屏切换与潜艇碰撞。
- `npm run test:pad` 使用两个页面验证拒绝权限后滑动、横屏切换、模拟四向倾斜、校准和暂停。也可指定 `GAME_URL` 连接线上站点。
- `npm run test:browser` 测试扫码配对所用链接、遥控、断线、跑酷和重新开始。
- `npm run test:worlds` 逐关测试加载、开始、四向控制与暂停，保存游戏截图。
- `npm run test:mission` 用独立手机页面实际遥控完成峡谷航线并进入下一关，约需一分钟。

无需 Python 即可运行游戏。重建素材时，可用 `tools/assets.py` 下载模型、`node tools/wreck.js` 转换沉船、`tools/terrain.py` 生成地形、`tools/plateau.py` 提取东京建筑、`tools/sky.py` 生成星空或附加 `--sunset` 生成夕阳。运行 `npm run test:worlds` 生成关卡截图，设置环境变量 `CITY_CARDS=1` 执行 `node tools/samples.js` 生成城市与冲浪的沿途画面，最后执行 `python tools/previews.py` 输出选关缩略图。用 `tools/satellite.py` 拼接卫星影像，`tools/scans.py` 打包模型和星空，`tools/caustics.py` 生成水下光斑，`tools/icons.py` 输出安装图标。`tools/cities.py` 处理城市照片和 OpenStreetMap 楼宇数据，需要 osmium。`tools/surf.py` 打包冲浪世界的动物、道具、礁石、天空和泡沫纹理，另需 meshoptimizer。以上脚本用到 requests、Pillow、OpenCV、NumPy、DracoPy、rasterio 和 OpenEXR。
