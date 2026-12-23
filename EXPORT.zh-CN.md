# INFALL 逐帧与音频导出

直接观看只需双击 `INFALL.html`。批量导出使用完整源码目录，保留同目录的 `export.mjs`、`modes.js` 及其依赖。在该目录打开终端，使用 Node.js 22 和已安装的 Chrome 或 Edge。未装项目依赖时先运行 `npm install`。导出从本地打开网页，无需服务器。

## 自由视角与倍速

播放器按 **S** 打开设置。单帧 PNG 使用当前朝向。图片序列和 WAV 仍按原镜头、1× 时间轴导出，实时倍速不会改写帧号、采样位置或成片时长。

需要编排镜头时，用 `#studio` 打开播放器并等待 `window.studio.ready`。例如在 10 Rs 宇航员模式的 119.64 秒向左下看，调用 `await studio.frame({modeId:'10rs-astro',time:119.64,direction:{yaw:-0.4,pitch:-0.2}})`。角度使用弧度，相对于该帧的原始朝向，向右、向上为正。逐帧更新两个角度即可导出连续转头。省略 `direction` 可恢复原镜头。

## Kerr 和自选航次

旋转黑洞支持 `kerr-10rs-astro`、`kerr-10rs-cinema`、`kerr-34rs-astro`、`kerr-34rs-cinema`。主线导演路线为 `kerr-eva`。使用游戏保存的 JSON 可复现实际轨道或剧情输入，建议先估算导出范围。帧号从 0 开始，结束帧不包含在内。

```powershell
node export.mjs --mode kerr-eva --estimate
node export.mjs --mode orbit-lab --orbit orbit.json --estimate
node export.mjs --mode custom-eva --replay flight.json --estimate
```

## 经典与史瓦西模式

用 `--mode` 或 `--modeId` 指定下表中的一个入口。默认 `10rs-astro`，3840 × 2160、60 fps、每帧 16 次采样，仅导出正片 PNG。表中为每个入口的正片总量。

| 场景 | 宇航员 | 电影视角 | 60 fps 帧数 | 48 kHz 每声道样本数 |
|---|---|---|---:|---:|
| Classic · 34 Rs · 80 秒 | `classic-astro` | `classic-cinema` | 4,800 | 3,840,000 |
| 10 Rs · 约 14 分 05 秒 | `10rs-astro` | `10rs-cinema` | 50,715 | 40,571,325 |
| 34 Rs · 约 1 小时 27 分 36 秒 | `34rs-astro` | `34rs-cinema` | 315,382 | 252,305,560 |

```powershell
node export.mjs --mode 34rs-cinema --wav --estimate
node export.mjs --mode 10rs-astro --out preview --width 1280 --height 720 --samples 2 --end 3
```

第一条只估算，不启动浏览器。输出的 `seconds` 是所选版本时长，`rangeSeconds` 和 `frames` 对应选定的画面区间，`rawRGBA` 是未压缩画面字节数，`wavBytes` 是含文件头的 WAV 字节数。长版 4K60 未压缩画面约 10.46 TB，PNG 实际体积随内容变化。第二条只试渲前三帧。

## 分段导出

以下命令分别导出跨视界的两秒画面与同期音轨、跨切黑点的六帧与同期音轨，以及长版第 100 至 102 秒的独立音轨。

```powershell
node export.mjs --mode 10rs-astro --out horizon --start 49440 --end 49560 --wav-range
node export.mjs --mode 10rs-astro --out cut --hold --start 50712 --end 50718 --wav-range
node export.mjs --mode 34rs-cinema --out sound --end 0 --audio-start 4800000 --audio-end 4896000
```

- 帧号和音频样本号均从 0 开始，**含起点，不含终点**。第 n 帧对应 n ÷ fps 秒。省略 `--start` 从首帧开始，省略 `--end` 导出到片尾。
- `--hold` 包含片尾静音黑场，10 Rs 延至 848 秒，34 Rs 延至 5,259 秒。Classic 始终为 80 秒。
- `--wav-range` 按画面区间导出 48 kHz、16 位、立体声 PCM WAV。每个边界按帧号 × 48,000 ÷ fps 向上取整，止于所选版本的最后一个有效样本之后。相邻区间可连续拼接。
- `--wav` 默认导出整条音轨。单独导整轨用 `--end 0 --wav`。`--audio-start`、`--audio-end` 按每声道样本号覆盖对应边界，自动开启音频。只要声音时仍需 `--end 0`。
- 可用 `--width`、`--height`、`--fps`、`--samples` 调整参数。单帧上限 3,500 万像素，每帧 1 至 128 次采样。8K 使用 `--width 7680 --height 4320`，可用尺寸还受显存和浏览器限制。
- 旧命令仅传 `--view astronaut` 或 `--view original` 时仍选择对应 Classic 版本，默认 24 fps。显式模式优先。

## 中断与续传

按 Ctrl+C 可取消。保留输出目录中的 `infall-settings.json` 和 `.wav.part`，重复原命令可续传。已通过文件头、尺寸及结尾检查的 PNG 会跳过。两个非经典场景的音频每次写入最多 12 秒，从最后一个完整立体声样本继续。Classic 音轨按原合成器一次生成，中断后需重新生成未完成的 WAV。

同一目录可追加相邻帧区间，PNG 使用原始帧号，WAV 文件名包含样本起止位置。更换网页、模式、时长、分辨率、帧率或采样数时请换用新的 `--out` 目录。遇到格式异常的同名文件，先移走该文件再重试。

可用 `--html` 指定网页、`--browser` 指定浏览器可执行文件。`--timeout` 按秒设置启动步骤、单帧或每个音频块的超时，默认 300 秒。完整参数见 `node export.mjs --help`。

## 可选合成 MP4

已安装 FFmpeg 时，可将上面的两秒跨视界片段合成为预览视频。更换区间时同步修改帧率、起始帧号、帧数和输入文件名。

```powershell
ffmpeg -n -framerate 60 -start_number 49440 -i "horizon/INFALL-10rs-astro-frame_%06d.png" -i "horizon/INFALL-10rs-astro-pcm_39552000-39648000.wav" -frames:v 120 -c:v libx264 -preset slow -crf 15 -vf "scale=out_color_matrix=bt709,format=yuv420p" -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 320k -movflags +faststart horizon.mp4
```

