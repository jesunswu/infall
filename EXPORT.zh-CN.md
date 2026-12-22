# 逐帧导出

准备 Node.js 22、Chrome 或 Edge。在 `export.mjs` 与 `index.html` 所在目录打开终端。导出时直接加载本地网页，无需启动服务器。

如果尚未安装 `playwright-core`，先运行一次以下命令。

```powershell
npm install --no-save --package-lock=false playwright-core@1.66.1
```

## 试渲与全片

先用独立目录试渲第 30 秒起的 3 帧，检查画面与耗时。

```powershell
node export.mjs --out preview --start 720 --end 723 --width 1280 --height 720 --samples 2
```

全片默认使用宇航员视角（`--view astronaut`），3840 × 2160、24 fps、每帧 16 次采样。80 秒共 1,920 张 PNG，另存该视角的整段 WAV。建议先留出数十 GB 空间。

```powershell
node export.mjs --out frames --wav
```

导出原版视角及配套音轨时，使用 `--view original` 并指定另一个目录。

```powershell
node export.mjs --view original --out frames-original --wav
```

- 帧号从 0 开始，包含 `--start`，不含 `--end`。第 i 帧取样时刻为 i ÷ fps 秒。`--fps` 可调整帧率，`--samples` 允许 1 至 64。
- 按 Ctrl+C 可中断。重跑同一命令会跳过已有帧。保留目录中的 `infall-settings.json`。更换网页、视角、分辨率、帧率或采样数时换用新目录。
- `--wav` 总是导出整段音轨。单独导出可用 `node export.mjs --out audio --end 0 --wav`。
- 可用 `--html` 指定网页，`--browser` 指定浏览器可执行文件。单帧超时默认 300 秒，可加 `--timeout 600`。查看全部参数用 `node export.mjs --help`。

## 可选合成 MP4

若已安装 FFmpeg，完成全片导出后可运行以下命令。合成原版时将两个输入路径中的 `frames/` 换为 `frames-original/`，输出文件名改用 `infall-original.mp4`。自定义帧率时同步修改 `-framerate`。

```powershell
ffmpeg -n -framerate 24 -start_number 0 -i "frames/frame_%06d.png" -i "frames/soundtrack.wav" -c:v libx264 -preset slow -crf 15 -vf "scale=out_color_matrix=bt709,format=yuv420p" -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 320k -movflags +faststart -shortest infall.mp4
```
