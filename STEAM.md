# 上架 Steam 指南

代码侧已经准备好:Electron 桌面壳、`steamworks.js` 成就与覆盖层集成、存档写入 `userData`(支持 Steam 自动云存档)。
**下面这些是必须由你本人在 Steamworks 后台完成的步骤**(需要你的开发者账号、付款与身份信息,我无法代办):

## 0. 注册与 AppID
1. 注册 [Steamworks 合作伙伴](https://partner.steamgames.com/),支付 **$100 应用费**(每款游戏一次,达到销售门槛可退还),完成税务/银行/身份验证。
2. 创建应用,得到 **AppID**。
3. 把项目根目录 `steam_appid.txt` 里的 `480`(Spacewar 测试号)改成你的 AppID。
   (发布到 Steam 的正式构建里可以保留该文件,Steam 客户端启动时会忽略它;仅用于本地调试。)

## 1. 构建游戏
```bash
npm install
npm run vendor          # 已随仓库提供 vendor/three;three 升级后再执行
npm run dist:win        # 输出 release/win-unpacked/ (Windows x64)
npm run dist:linux      # 输出 release/linux-unpacked/ (需在 Linux 上构建)
```
- 图标来自 `build/icon.png`(512×512,已由游戏自身渲染生成)。
- `steamworks.js` 的原生模块已配置为 `asarUnpack`,无需额外处理。
- 首次启动如果没有运行 Steam,会自动降级为单机模式(成就调用被忽略)。

## 2. 成就(Steamworks → 应用管理 → 统计和成就)
在后台创建下面 28 个成就,**API 名称必须与下表完全一致**(图标 256×256,可用游戏截图/图鉴图标制作):

`ACH_FIRST_HARVEST` `ACH_HARVEST_100` `ACH_HARVEST_1000` `ACH_LEVEL_10` `ACH_LEVEL_25` `ACH_LEVEL_50` `ACH_RICH_10K` `ACH_RICH_1M`
`ACH_LAND_5` `ACH_LAND_ALL` `ACH_ANIMALS_10` `ACH_ANIMALS_ALL` `ACH_CATCH_1` `ACH_CATCH_100` `ACH_FISH_ALL` `ACH_CROP_ALL`
`ACH_FLOWER_ALL` `ACH_TREE_20` `ACH_HOUSE_3` `ACH_FURNITURE_30` `ACH_DECOR_100` `ACH_QUESTS_10` `ACH_RAIN` `ACH_SLEEP`
`ACH_GIANT` `ACH_FLY` `ACH_ORDERS_20` `ACH_YEAR`

名称与描述在游戏里已有中英文文案(`src/game/data.js` 的 `ACHIEVEMENTS`),可直接复制到后台做本地化。

## 3. Steam 云存档
存档文件:`%APPDATA%\HappyFarmLife\savegame.json`(macOS: `~/Library/Application Support/HappyFarmLife/`,Linux: `~/.config/HappyFarmLife/`)。
在 Steamworks → 应用管理 → Steam 云 → **Auto-Cloud** 中添加:
- Root: `WinAppDataRoaming`(Windows),Subdirectory: `HappyFarmLife`,Pattern: `savegame.json`
- 同样为 macOS(`MacAppSupport`)与 Linux(`LinuxXdgConfigHome`)各加一条。

## 4. 商店页素材(需要你准备/确认)
| 素材 | 尺寸 | 说明 |
| --- | --- | --- |
| 头部胶囊 | 920×430 | 商店页顶部 |
| 小胶囊 | 462×174 | 搜索列表 |
| 主胶囊 | 1232×706 | 首页推荐 |
| 竖版胶囊 | 748×896 | |
| 库存英雄图 | 3840×1240 | 库中背景,不含 Logo |
| 库存 Logo | 1280×720 透明 PNG | |
| 截图 | ≥1920×1080,至少 5 张 | 游戏内 `F12` 可直接截图(保存到「图片/HappyFarmLife」) |
| 预告片 | 可选 | 用 OBS 录制 |

`docs/` 目录里已生成了部分参考截图,可作为起点。商店页文案(简介、标签)建议标签:`Farming Sim`、`Cute`、`Relaxing`、`Building`、`Casual`、`Singleplayer`、`3D`。

## 5. 上传构建(SteamPipe)
1. 下载 [SteamCMD](https://developer.valvesoftware.com/wiki/SteamCMD)。
2. 编辑 `steam/depot_build.vdf` 与 `steam/app_build.vdf`,把 `YOUR_APP_ID`、`YOUR_DEPOT_ID` 换成后台给的值。
3. 运行:
   ```bash
   steamcmd +login <你的账号> +run_app_build "F:\...\steam\app_build.vdf" +quit
   ```
4. 在后台 **安装 → 启动选项** 里把可执行文件设为 `HappyFarmLife.exe`,平台 Windows。
5. 在“构建”里把构建设为 `default` 分支,先用 beta 分支自测。

## 6. 发布前检查清单
- [ ] 商店页 + 内容调查问卷(年龄分级)+ 定价填写完成,并**提交审核**(商店页审核 ~3–5 个工作日,构建审核 ~1–2 个工作日)
- [ ] 在干净的 Windows 机器(无 Node/浏览器开发环境)上测试 `win-unpacked`
- [ ] 测试无网络、Steam 未运行、Steam 运行三种情况
- [ ] 测试存档:新游戏 → 退出 → 继续;删除存档;云同步
- [ ] 测试 1280×720 与 3840×2160、窗口/全屏(F11)
- [ ] 各画质档位性能(设置 → 画质),核显笔记本建议默认「中」
- [ ] 法务:代码原创,依赖仅 Three.js(MIT)、Electron(MIT)、steamworks.js(MIT);程序化生成资源无第三方版权问题
- [ ] (可选)Steam Deck:手柄已基础支持,可在 Steam 输入里使用“手柄”模板

## 不能由代码替你完成的事
账号/付款/税务、商店页审核、AppID、成就图标上传、定价与发行决策、市场推广——这些必须由你在 Steamworks 完成。
