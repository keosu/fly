# 素材说明

完整链接和许可见 [场景来源](../public/credits.html)。从游戏内选关面板的「场景来源」也可进入。

- 上海、深圳、北京近景使用 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright) 的楼宇轮廓和高度（ODbL 1.0）。高架赛道、桥梁、隧道、牌楼、建筑间距、灯光和交通为游戏设计。三地实拍远景分别来自 Wikimedia Commons 的 King of Hearts、Sparktour（均为 CC BY-SA 4.0）和 N509FZ（CC BY 4.0）。原片链接、修改说明和派生数据下载见[场景来源](https://keosu.github.io/fly/credits.html)。
- 东京楼宇来自日本国土交通省 Project PLATEAU，东京塔改编自 libraz 的 [Tokyo Night Flight](https://github.com/libraz/tokyo-nightflight)。
- 真实地形使用 Mapzen Terrain Tiles 的高程数据和 Sentinel-2 影像。Contains modified Copernicus Sentinel data 2023, 2024, 2025.
- Poly Haven 提供 CC0 天空、岩石与地表材质，以及冲浪世界的浮标、航标、木桶、漂木和帆船。[mint.gg](https://mint.gg/free-3d-models) 提供 CC0 海豚、座头鲸、虎鲸、大白鲨、蝠鲼、飞鱼和海龟，游动动画在着色器中生成。WebGL Aquarium 提供鱼群、海草与水下遗迹，许可见 [aquarium.txt](../public/licenses/aquarium.txt)。
- NASA Scientific Visualization Studio 的 Deep Star Maps 2020 提供银河与星图。
- [Robert Gaskin Wreck](https://github.com/thousand-islands-shipwrecks/robert-gaskin) 的船体与贴图转换后继续使用 CC BY-SA 4.0。
- [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) 提供航天器与小行星模型。场景中的航天器位置与距离为虚构。
- Three.js 及其 GLTFLoader 和 DRACOLoader（MIT），Google Draco（Apache 2.0），Fontsource Orbitron 和 Exo 2、ws、qrcode。第三方库许可见文件头、[draco.txt](../public/licenses/draco.txt) 和对应 npm 包。

## 重建素材

素材已随仓库提交，运行游戏不需要 Python。以下脚本都从仓库根目录执行，下载内容缓存在 `tools/cache/`，结果写入 `public/assets/`。

| 脚本 | 用途 |
| --- | --- |
| `tools/assets.py` | 下载 NASA 模型、地球贴图和沉船原始文件 |
| `tools/wreck.js` | 用 Node.js 转换沉船模型，需先运行 `assets.py` |
| `tools/terrain.py` | 生成地形高程和 `tools/sources/` 中的地表底图 |
| `tools/satellite.py` | 把卫星影像叠加到地表底图，需先运行 `terrain.py` |
| `tools/plateau.py` | 提取东京建筑 |
| `tools/cities.py` | 处理城市照片和 OpenStreetMap 楼宇 |
| `tools/sky.py` | 生成星空，加 `--sunset` 生成夕阳 |
| `tools/scans.py` | 打包岩石、水族馆模型、材质和银河 |
| `tools/caustics.py` | 生成水下光斑 |
| `tools/surf.py` | 打包冲浪的动物、道具、礁石、天空和泡沫，可指定 `animals`、`props`、`rocks`、`skies`、`night`、`foam` |
| `tools/icons.py` | 输出安装图标 |
| `tools/previews.py` | 把测试截图缩成选关缩略图 |

更新缩略图时，先运行 `npm run test:worlds`，再设置 `CITY_CARDS=1` 运行 `node tests/browser/samples.js`，最后运行 `python tools/previews.py`。

脚本用到 requests、Pillow、OpenCV、NumPy、DracoPy、rasterio 和 OpenEXR。`cities.py` 另需 osmium，`surf.py` 另需 meshoptimizer。
