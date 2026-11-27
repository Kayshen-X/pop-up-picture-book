# 有声立体绘本 Skill

用 Codex 做一个可以翻页、环绕和听故事的绘本网站。Skill 包含《云朵修理铺》的封面和三章、Three.js 纸雕舞台、普通话旁白播放器，以及检查插画与音轨映射的脚本。

[体验星光书屋的 20 本绘本](https://oss.zseven.cn/pbook/index.html) · [阅读 Skill](SKILL.md)

## 安装

```bash
git clone https://github.com/Kayshen-X/pop-up-picture-book.git ~/.codex/skills/pop-up-picture-book
```

在 Codex 中调用 `$pop-up-picture-book`，再提供你的故事、角色设定或目标站点。

## 运行示例

在仓库根目录执行

```bash
python3 -m http.server 4178 --directory assets/starter
```

在浏览器打开 [示例书架](http://localhost:4178/)。进入《云朵修理铺》后，可切换原画和纸雕，点击「听绘本」可连续播放。示例从星光书屋公开站加载 4 段演示旁白。

将示例用作新站点时，编辑 `assets/starter/books.js` 和 `reliefs.js`，替换插画、正文和逐页音轨。使用本地 MP3 时，删除 `index.html` 上的 `data-narration-root`。把静态目录整体上传到托管位置，保留相对路径。

```bash
node scripts/check-site.mjs assets/starter 1 --external-audio
```

[纸雕场景](references/paper-scenes.md) · [旁白与静态发布](references/voice-and-publish.md)

## 许可与素材

原创代码与 Skill 文档采用 MIT 许可。Three.js 和 OrbitControls 保留随附的 [上游许可](assets/starter/vendor/LICENSE)。示例插画由 ImageGen 生成，旁白通过公开演示站提供。
