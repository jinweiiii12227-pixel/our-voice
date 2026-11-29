# 心声 Our Voice

一款像素风的竞争策略桌游。四个动物社群在同一片森林里，各有完全不同的赢法：抢地盘、交易、揭发对手，先到 30 分的人赢。副本《谁想去学校？》取材自一件仍在发生的真实事件，玩完才会揭晓。

## 怎么玩

- **单人**：选“单人”，挑一个阵营，和 2–3 个电脑对手玩。
- **同一台设备**：打开首页，选“同一台设备”，3–4 人轮流操作。
- **线上联机**：每个人用自己的手机或电脑打开同一个网址。
  1. 一个人选“线上联机”，写名字，点“开房间”，会得到 4 位房间码。
  2. 点“复制邀请链接”发给朋友，或让朋友输入房间码加入（2–4 人）。
  3. 人到齐后，房主选模式并点“开始游戏”。
  4. 交易请求会弹到对方的设备上，由对方决定接受或拒绝。
  5. 有人断线：用同一个房间码、同一个名字重新加入，就能回到原来的位置。

联机说明：游戏状态保存在房主的浏览器里，房主关掉页面，这一局就结束了。连接使用 PeerJS 的公共信令服务器，玩家之间点对点传输。少数网络（例如部分公司网络、严格的手机网络）可能连不上，遇到时换一个网络或开热点再试。

## 规则

完整规则见 [design/rules-v06.md](design/rules-v06.md)。

## 部署到 Vercel

纯静态网站，不需要编译：

1. 在 Vercel 选 **Add New → Project**，导入这个 GitHub 仓库。
2. Framework Preset 选 **Other**，Build Command 和 Output Directory 留空。
3. 部署完成后，网址就是游戏首页；像素工具在 `/tools/pixel.html`。

## 文件结构

| 路径 | 内容 |
| --- | --- |
| `index.html` | 可以直接部署的游戏（由 `scripts/build.py` 生成） |
| `tools/pixel.html` | 心声像素工坊：图片转像素、程序生成树木石头、像素编辑器 |
| `assets/` | 美术素材：`t_` 地块、`b_` 建筑、`h_` 各阵营的家、`c_` 角色、`i_` 图标 |
| `src/` | 源码（`index.src.html` 游戏、`pixel-tool.src.html` 工具、`icons.js` 占位小图标） |
| `fonts/` | Fusion Pixel 像素字体（SIL OFL 1.1，作者 TakWolf） |
| `peerjs.min.js` | 联机用的 PeerJS 1.5.4（MIT） |

## 修改后重新生成

改 `src/` 里的文件或替换 `assets/` 里的图片后：

```bash
pip install fonttools brotli pillow
python3 scripts/build.py
```

脚本会把字体裁成只包含用到的字、把素材尺寸写进页面，生成新的 `index.html` 和 `tools/pixel.html`。

本地测试联机时，可以用自己的信令服务器：在网址后面加 `?peerhost=127.0.0.1&peerport=9000&peerpath=/myapp`。

## 授权

- 字体：Fusion Pixel，SIL Open Font License 1.1，见 `fonts/LICENSE-OFL.txt`。
- PeerJS：MIT License。
- 美术素材与游戏内容：版权归作者所有。
