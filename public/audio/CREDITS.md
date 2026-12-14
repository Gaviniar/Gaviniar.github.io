# 山顶环境音素材

以下音频来自 Freesound 发布的 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 素材。本站使用公开的高质量 MP3 预览制作本地片段。

| 文件 | 作者与原始录音 | 处理 |
| --- | --- | --- |
| ridge.mp3 | kyles · [mountain wind heavy strong gusts Swiss Alps.flac](https://freesound.org/people/kyles/sounds/454092/) | 瑞士阿尔卑斯山阵风，截取 123–169 秒和 2–41 秒，交叉淡化 6 秒。以原速的 90% 播放，抑制突发低频，循环处淡化 7 秒 |
| embers.mp3 | Spandau · [campfire.wav](https://freesound.org/people/Spandau/sounds/40699/) | 佛蒙特州篝火，选用前 60 秒中木柴轻响清晰的片段，避开较大的爆裂声。以原速的 93.75% 播放，降低间隙中的嘶声并交叉淡化衔接 |
| sparks.mp3 | Spandau · [campfire.wav](https://freesound.org/people/Spandau/sounds/40699/) | 取自同一录音的另一段木柴爆裂声 |
| rain.mp3 | soundrecorder7 · [Light Rain](https://freesound.org/people/soundrecorder7/sounds/167034/) | 小雨，截取 0.7–25.7 秒，交叉淡化 2 秒 |
| hawk.mp3 | TRP · [210227 Red Tailed Hawk](https://freesound.org/people/TRP/sounds/616926/) | 红尾鵟鸣叫，节选并加入山谷回响 |
| thunder.mp3 | dr19 · [Distant Thunder isolated.wav](https://freesound.org/people/dr19/sounds/414064/) | 墨尔本远雷，截取前段 |
| scree.mp3 | AlanCat · [rockfall2a.wav](https://freesound.org/people/AlanCat/sounds/389303/) | 落石，节选并加入山谷回响 |
| roar.mp3 | Breviceps · [Dragon, several roars, growls and snarls](https://freesound.org/people/Breviceps/sounds/479380/) | 设计音效，截取 15.43–21.30 秒，轻度降调（约 0.94×）、保留喉音中频泛音并加入山谷回响与响度规范化 |

所有片段都经过滤波和立体声峰值控制。风、火、雨采用不同长度的循环。

音频按场景分包，首次启用或天气变化时按需加载。每个 `.bank` 文件的首行是按片段顺序排列的 JSON 对象，键是去掉扩展名的文件名，值为字节数。换行符 LF 后依次存放对应 MP3 字节。

- ridge.bank 包含 ridge、hawk、scree 和 roar
- embers.bank 包含 embers 和 sparks
- rain.bank 包含 rain 和 thunder
