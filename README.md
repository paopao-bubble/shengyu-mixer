# 声屿调音台 · Shengyu Mixer

在电脑上打开一首歌，分离**人声、鼓组、贝斯、吉他、钢琴和其他伴奏**。可以把主唱调轻一点，独听贝斯，在雨声中练唱，或把单轨下载到自己的音频工作站。歌曲由本机处理。

Local browser-based audio mixer with six-stem Demucs separation, stereo waveforms, independent tempo and pitch controls, and mix or stem export in 12 formats. The interface is in Simplified Chinese.

![声屿调音台的播放器、六轨推子和环境音](调音台预览.png)

| 功能 | 可用时间 |
| --- | --- |
| 真实双声道波形、0.5×–2× 倍速、±12 半音变调、环境音、混音导出 | 导入完成 |
| 伴唱平衡、六轨音量、静音、独听、单轨导出 | 分离完成 |
| 鼓组改编、主旋律重奏 | 分离完成后手动开启，实验阶段不保证效果 |

## 快速开始

已在 Windows x64、Python 3.12 和 Chromium 上测试。分轨使用 CPU，无需独立显卡。完整功能依赖本机 Python 服务，直接打开 HTML 或仅部署到 GitHub Pages 无法运行分轨和导出。

1. 安装 [Python 3.12 x64](https://www.python.org/downloads/windows/) 和带有 `rubberband` 滤镜的 [FFmpeg 完整版](https://ffmpeg.org/download.html)。将含有 `ffmpeg.exe`、`ffprobe.exe` 的目录加入 PATH。
2. 在 GitHub 选择 **Code → Download ZIP**，解压到有写入权限的文件夹。也可以在 PowerShell 里执行下方命令。
3. 双击 **启动调音台.cmd**。首次启动会在项目目录中创建虚拟环境并安装依赖，首次分轨会下载并校验约 52 MiB 的模型文件。完成后可离线使用。使用期间保留命令窗口，退出时关闭它。

```powershell
git clone https://github.com/paopao-bubble/shengyu-mixer.git
Set-Location shengyu-mixer
.\启动调音台.cmd
```

如需手动安装，可在项目目录运行以下命令。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe separate.py
.\.venv\Scripts\python.exe server.py
```

浏览器会自动打开 [http://127.0.0.1:8765/](http://127.0.0.1:8765/)。建议使用新版 Edge 或 Chrome。

## 试调一首歌

1. 点击 **导入音乐** 或拖入音频文件。单首上限为 10 分钟、300 MB。页面会读取内嵌标题、歌手和封面。
2. 波形图按时间段统计解码后左右声道的最大、最小采样值。拖动定位，点击独听或静音可查看相应变化。波形按原曲时间轴绘制，包含推子、伴唱、主音量和已选环境音，显示变调及限幅前的采样包络。
3. 文件载入后可立即播放、变速、变调和添加环境音。本机 CPU 在后台自动分离，整首歌可能需要几分钟。可以取消分离，稍后点击 **开始分离**。显示 **已分离** 后，伴唱、多轨和改编可用。
4. **伴唱** 居中保留全部音轨，左移减弱伴奏，右移减弱人声。每轨音量可从 0% 调到 150%。**M** 静音，**S** 独听，支持同时独听多轨。各轨音量、静音、独听和伴唱叠加生效。双击滑条恢复默认值。若听不到某轨，先点 **重置**。
5. 选择林语、夏夜、溪流、听雨、海浪或篝火，调整环境音量。溪流和听雨使用实地录音，其余使用合成音。环境音循环播放，独立于歌曲的速度、音高和独听开关。
6. 点击 **导出音频**，选择 **当前混音** 或分离单轨，再选格式。混音采用点击时的设置，包括主音量、静音、伴唱和环境音。单轨直接使用模型分离的文件，跳过所有调节和改编。原始文件保持不变。

## 单曲精调

点击 **波形选区**，拖动波形选定一段，或在选定后输入 A、B 秒数。开启 **区间循环** 后播放可反复试听。每首歌保留一个选区，重新框选会把已有区间调节移到新位置。点击 **清除选区及调节** 可移除这段编辑。

选区默认调节全部音乐，环境音独立播放。分离完成后可切换到人声、鼓组等分别调节。区间音量与全曲推子相乘，区间静音只影响选中的对象。**当前混音** 导出整首，**选区混音** 仅导出 A 到 B。**六轨打包** 下载六个完整的原始分离 WAV。

同一浏览器、同一本机地址重新导入相同内容后，自动恢复推子、环境音、循环和选区设置。分轨相关设置在分离完成后生效。重置会覆盖本机保存的设置。

## 导入和导出

支持 MP3、FLAC、OGG（Vorbis）、WAV、M4A（AAC）、AAC（ADTS）、Opus、WMA、AIFF、WV（WavPack）、AC3 和 WebM（Opus）。各格式使用对应的编码器，导出窗口会显示采样率和编码信息。

原曲解码为 44.1 kHz、16 位立体声供本机分轨。建议用 WAV 下载分离单轨，可完整保留模型输出的 32 位浮点采样。混音 WAV 为 16 位。单轨峰值超过满刻度时，导出为其他格式会整体降低增益，避免削波。分离失败或被取消时只能使用原曲，页面不会补入模拟音轨。

## 改编实验的范围

- **变曲风** 根据分离出的鼓组估计固定速度和重拍，用合成鼓组演奏 DJ 四拍或 R&B 摇摆节奏。其他轨保留。自由速度、弱鼓点、三拍子及中途变速的歌可能对不准。
- **变乐器** 从人声轨用自相关估计单声部基频，合并稳定音符，用钢琴或八音盒音色替代演唱。适合单人清唱或主唱突出的歌曲。和声、滑音、说唱和气声可能漏音或错音，切回 **原唱** 即可恢复。
- 六轨分离采用 [Demucs htdemucs_6s](https://github.com/facebookresearch/demucs)。各轨为模型估计，可能有串音，钢琴尤其容易和其他乐器混在一起。**其他** 也包括重建残差。没有对应乐器的歌曲可能得到接近静音的轨道。
- 播放用 Web Audio 和 Signalsmith Stretch，导出用 FFmpeg 和 Rubber Band。极端变速、变调或大音量时，实时监听和导出的音色、峰值可能略有不同。

## 本机文件与常见问题

- 服务仅监听 127.0.0.1。歌曲在本机处理。解码后的音频、封面、分轨及改编缓存放在 `.cache`。重新导入相同内容会复用已完成的结果。下次启动时清理超过七天的歌曲目录。关闭服务后可以手动清空缓存。三分钟歌曲的原曲和六轨 WAV 约占 394 MiB，另有改编文件。
- **分离失败**。检查网络、可用内存及磁盘空间。先运行 `.\.venv\Scripts\python.exe separate.py` 检查模型下载。模型保存在 `.models`。浏览器会同时加载六轨音频，内存不足时请先截取较短的片段。
- **导出失败**。在 PowerShell 运行 `ffmpeg -hide_banner -filters | Select-String rubberband` 检查变速变调支持。用 `ffmpeg -hide_banner -encoders` 检查所选编码器，部分精简构建缺少 libmp3lame、libvorbis 或 libopus。
- **隐私**。本地服务面向单用户使用，请勿将端口直接暴露到公网。向项目反馈问题时请勿上传私人音频、缓存或凭据。

## 开发与测试

| 文件 | 用途 |
| --- | --- |
| `server.py` | 本机服务、音频解码、缓存、混音和编码 |
| `separate.py` | 模型校验、分段推理和音轨重建 |
| `public/` | 播放器、混音控制、波形、环境音预设 |
| `arrange.py`、`synth.py`、`make_media.py` | 实验性改编和环境音生成 |

在 PowerShell 执行下列测试。波形测试需安装 Node.js，运行网页本身无需 Node.js。

```powershell
node --test test_waveform.mjs
$env:TEST_DEMUCS = '1'
.\.venv\Scripts\python.exe -m unittest -v
```

默认使用仓库内的环境音测试分离。将 `TEST_AUDIO` 设为你有权使用的本地音频路径可测试其他文件。省略 `TEST_DEMUCS` 可跳过模型测试。

## 授权与致谢

溪流和听雨录音的来源及署名见 [第三方声明](THIRD_PARTY.md)。项目原创代码及合成环境音采用 [MIT 许可证](LICENSE)。第三方组件保留各自的授权条款，详见 [第三方声明](THIRD_PARTY.md)。导入歌曲的相关权利由原权利人保留。
