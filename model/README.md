# 弦序的坐姿演奏者、吉他与双手

按下方步骤生成工程后，用 Blender 4.5 LTS 打开 `local/model/弦序-吉他与双手.blend`。相机默认显示人物全景。按空格播放练习曲开头四小节的动作。第 1、82、163、244 帧分别标记 Em、D5/A、C、D5/A。工程不含原曲音频，时间轴从第一下拨弦开始，24 帧/秒，共 324 帧。

- 在大纲视图的 Studio 集合选择 Neck 或 Soundhole 相机，按小键盘 Ctrl + 0 切换到左手或右手。Teacher 对应人物全景，Concert 对应吉他全景，Thumb 观察琴颈背面，Player 从演奏者方向看琴。按 F12 渲染当前帧。
- 两只手各有 21 根骨骼，Performance body 另有躯干、头和两侧上臂共 4 根骨骼。下半身保持坐姿。要编辑动作，打开视图叠加显示，选择 Performance L 或 Performance R，切换到姿态模式。动画已经逐帧记录，在动作编辑器中可以调整或删除关键帧。
- 吉他有效弦长 648 毫米，20 品，琴枕为 X 轴原点。工程夹第 3 品，弦序按当前曲谱实时移动变调夹。木纹和护板等贴图已打包到工程文件里。

## 重新生成

以下命令在项目根目录运行，需要 Node.js 22、已安装的项目依赖和 Blender 4.5。重新运行会替换自动生成的工程、贴图和模型，请先另存手工修改的文件。

```sh
npm run build
node model/poses.mjs
"$HOME/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python-exit-code 1 --python model/studio.py -- --render
"$HOME/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup "local/model/弦序-吉他与双手.blend" --python-exit-code 1 --python model/verify_scene.py
npm test
```

`model/poses.mjs` 使用练习室的关节计算和实际谱面生成动作。`model/studio.py` 通过 Blender 创建琴体、指板、硬件、双手、指甲和袖口，导出 `public/performance.mesh`、三张贴图、Blender 工程和 `local/tmp/cycles.png`。`model/teacher.py` 生成人物、衣物、琴凳和地毯。`src/hands/posture.js` 用坐姿空间的肩部位置和吉他空间的手腕位置计算手肘。`src/hands/rig.js` 处理手型、手指屈伸、换把和拨弦。演示曲目开头没有扫弦，工程内的拨片对象默认隐藏。弦序会按模式在扫弦事件显示拨片。

模型以小端 32 位整数保存 JSON 头长度，头部记录骨骼、材质、顶点布局及偏移，其后为交错浮点顶点数据与 16 位三角形索引。弦序以同一套骨骼和权重实时驱动双手。单独保存 .blend 的手工修改不会自动更新应用。

`node scripts/hands-demo.mjs` 会用 Chrome 和 FFmpeg 录制应用里练习曲前四小节的双手示范，输出 `local/tmp/demo.mp4`。它按固定的音频时间截帧，再合入随附的音频。

## 素材来源

手和部分前臂的基础网格、静止骨架与权重摘自 [MakeHuman Community](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) 的 CC0 1.0 资源，原作者为 Data Collection AB、Joel Palmius 和 Jonas Hauquier。该基础网格只使用了手和前臂部分。坐姿人物其余部分为本工程制作。

`palm.json` 与 `joints.json` 已经包含必要数据。只有需要重新提取时，才需从该项目的 [数据目录](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data) 取出 `3dobjs/base.obj`、`rigs/default.mhskel`、`rigs/default_weights.mhw`，分别放入 `local/tmp/anatomy.obj`、`local/tmp/default.mhskel` 和 `local/tmp/default_weights.mhw`，运行 `python3 model/extract_hand.py`。


手型调整参考了 Bradford Werner 的[左手教学](https://www.thisisclassicalguitar.com/left-hand-technique-and-position/)和[右手教学](https://www.thisisclassicalguitar.com/right-hand-technique-for-classical-guitar/)。角色采用民谣吉他坐姿。动作由谱面与关节模型生成，不代表原演奏者的实际手势。第一人称相机向琴的正面偏移了一些，方便初学者辨认琴弦。
