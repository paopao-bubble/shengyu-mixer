# 第三方组件

## 随仓库提供

| 文件 | 来源 | 授权 |
| --- | --- | --- |
| `public/icons.js` | [Lucide](https://lucide.dev/) 图标子集，取自 lucide-static 1.91.0 | [ISC 与部分 Feather 图标的 MIT 声明](public/lucide.LICENSE) |
| `public/SignalsmithStretch.mjs` | [Signalsmith Stretch](https://github.com/Signalsmith-Audio/signalsmith-stretch) 1.3.2，浏览器实时变调 | [MIT](public/stretch.LICENSE) |

## 环境录音

两段录音取自 [Blanket](https://github.com/rafaelmardojai/blanket/blob/master/SOUNDS_LICENSING.md)，经截取、首尾交叉淡化、音量调整和 Ogg Vorbis 转码。

- 溪流 stream.ogg — [Stream，gluckose](https://freesound.org/people/gluckose/sounds/333987/)，CC0。
- 听雨 rain.ogg — [Rain，alex36917](https://freesound.org/people/alex36917/sounds/524605/)，Porrumentzio 编辑，[CC BY](https://creativecommons.org/licenses/by/4.0/)。发布含此录音的混音时请保留署名及来源。

## 运行时安装或下载

- Python 包清单见 [requirements.txt](requirements.txt)，包括 [PyTorch](https://pytorch.org/)、[Demucs](https://github.com/facebookresearch/demucs)、[Flask](https://flask.palletsprojects.com/)、NumPy、SciPy 和 SoundFile。
- [Demucs 六轨权重](https://dl.fbaipublicfiles.com/demucs/hybrid_transformer/5c90dfd2-34c22ccb.th) 由客户端从原站下载，下载完成后按 [separate.py](separate.py) 中的 SHA-256 校验。模型文件不包含在本仓库中。
- [FFmpeg 与 FFprobe](https://ffmpeg.org/) 通过本机命令行调用。变速变调导出需要 FFmpeg 构建包含 [Rubber Band](https://breakfastquay.com/rubberband/)。本项目不分发这些可执行文件。

使用或重新分发第三方软件、模型及其依赖时，请参阅相应上游的授权与使用条款。
