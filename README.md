# ByteValley 的 jinsb 插件源

订阅地址，在 jinsb 的 Sources 里添加：

```
https://ByteValley.github.io/jinsb-repo
```

## Spotify 歌词增强 0.0.2

- 歌词源：QQ 音乐、网易云、酷狗、LRCLIB，按设置的顺序尝试。
- 显示：锁屏和控制中心的播放信息（双行、歌手行、标题行），或通知中心里一条不断更新的通知。
- 翻译：简中、繁中、英、日、韩。目标是中文时优先用歌词源自带译文；没有时可用 Google 机器翻译（非官方接口，会把歌词文本发给 Google）。
- 简繁转换：歌词原文可统一成简体或繁体。
- 发音：粤语标粤拼，闽南语标台罗。优先用歌词源自带的，否则用内置词典。
- 离线：最近 100 首的歌词、译文和发音会保存在手机上，断网也能显示。

安装后，在 Apps 里选 Spotify，点 Inject。Spotify 关闭后需要重新注入。Spotify 自带的歌词页不受影响。

## 更新

改 `src/`，把插件 `package.json` 里的 `version` 加大，然后：

```
node build.mjs && node test/run.mjs
```

提交后 GitHub Pages 会自动更新。首次使用：Settings > Pages > Deploy from a branch > `main` / `(root)`。

本版本通过官方源构建器格式校验与模拟桥接测试；尚未完成 iPhone 真机验证。第三方歌词及翻译服务的可用性受网络、地区及服务方变更影响。

### 0.0.2
修复网络响应解码使用 NSString.alloc() 时可能导致 jinsb 2.0.6 自身崩溃的问题，改用 NSData 的 Base64 编码方法和 JavaScript UTF-8 解码。依据 iPhone 15 Pro Max 崩溃日志定位；修复已通过离线模拟测试，尚未在设备上重新运行验证。
