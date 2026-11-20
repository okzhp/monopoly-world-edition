# 棋盘图像资源

六张原图来自 `workflow/大富翁调整建议.md` 指定的本机参考文件，按起点、监狱、免费停车场、进牢、命运、机会命名。原始 PNG 保留，页面使用 `*-clean.png` 校正版；资源由 Vite 打包，不依赖本机 MarkText 缓存目录。

校正版通过内置 imagegen 编辑，非 CLI 模式。目标是清除邻格杂边、轻微裁剪并校正摄影倾斜，保留文字、金额、人物和原有构图。页面采用铺满裁剪绘制，不添加异色色带；左下角监狱在绘制时额外顺时针旋转 90°。

## 编辑提示词

每张的完整提示词由以下开头、对应描述和共同约束组成。

开头：

> EDIT TARGET is the attached existing photographed board-game tile, not a style reference.

对应描述：

- `go`: Square board game GO corner. Exact Chinese text 起点, 经过此处可得 奖金, and $2000. Preserve all four cartoon portraits and the left arrow.
- `jail`: Square board game jail corner. Exact Chinese 坐牢 at top and 路过 below. Preserve the boy and prison bars, stripes and dots.
- `free-parking`: Square free parking corner. Exact Chinese 免费停车场 and English FREE PARKING. Preserve the red car and cartoon boy.
- `go-to-jail`: Square go-to-jail corner. Exact Chinese 进牢. Preserve both cartoon hands and handcuff chain and dotted gray background.
- `destiny`: Portrait DESTINY board tile. Exact Chinese 命运, English DESTINY, large orange exclamation mark. Preserve yellow paper texture.
- `chance`: Portrait CHANCE board tile. Exact Chinese 机会, English CHANCE, large red question mark. Preserve peach paper texture.

共同约束：

> Do ONLY tiny geometric cleanup: correct its slight camera tilt/perspective so the panel edges and its printed text baselines are truly horizontal/vertical. Trim the thin mixed-color/black strips of neighboring panels and stray border artifacts from all four edges, typically just 1–3% from edges. The output must be a single full-bleed rectangular texture of ONLY this tile, its original background reaches every edge, no mat, margin, colored padding or added frame. Preserve the source aspect ratio (near square for corner panels, portrait for event panels), every Chinese/English word, exact numerals, all original drawings, their layout, colors, print and paper texture. This is a minimal conservation edit. Do not reinterpret, redraw, replace, recolor or add anything. Do not crop important letters or portraits. No transparent border. No mockup or montage.

图片印刷文字不作为规则数据源：例如起点图保留 `$2000`，实际过起点薪资以 `GameConfig.salaryAmount` 为准（默认 `$200`）。
