# 记录中心转 eBird

将中国观鸟记录中心导出的 Excel / CSV 转成 eBird 导入文件。支持批量处理、鸟名匹配、地点记忆和离线使用。所有观察数据仅在浏览器本地处理。

## 使用

[下载 HTML 发布版](https://github.com/Jimmy418518/Birding/releases/latest)

1. 下载项目根目录的 **index.html**，用浏览器打开。
2. 上传记录中心导出文件，补全人数、是否记录全部鸟种等缺失信息。
3. 下载生成的 CSV，在 eBird 选择 **Record Format (Extended)** 上传。超过文件限制时会生成包含多个 CSV 的 ZIP。

CSV 的第一列（俗名）有意留空，第二、三列分别为属名和种加词，请勿删除空列。所有清单校验通过后才能下载，避免遗漏待处理记录。

扇尾沙锥（Gallinago gallinago）和原鸽（Columba livia）可能仍需在 eBird 选择同名鸟种并点击“应用修正”。这是其他转换项目也复现的导入器特例；工具会给出提示。

## 保留的数据与校验

按报告编号分组，保留数量、日期、起止时间和已有努力量。支持科学名变更及中文旧名对照；涉及分类拆分时需确认。缺失数量使用 eBird 的 X，不把零数量改成 1；重复鸟种、跨日或异常时长会阻止导出。坐标可不填，GCJ-02 坐标可显式转换为 WGS84。

设置中可替换 eBird 名录，备份和恢复已确认的对应及常用地点。观察记录不存入本机记忆。

## 开发

无需安装前端依赖，SheetJS 和 fflate 已随项目保存。Node.js 用于测试和打包；Python 3 仅用于本地预览或更新名录。

```sh
npm test
npm run build
npm run dev
```

`npm run build` 在项目根目录生成单文件 `index.html`。`dist/` 是可独立托管的开发版本。更新捆绑名录的脚本为 `scripts/prepare-data.py`，用 `--help` 查看输入要求。

## 数据与来源

- eBird/Clements v2026，官方名录下载于 2026-12-10，包含 18,631 个可报告分类条目。
- 郑四名录及旧名对照用于匹配；学名变更参考 commonBird 和 Clements 官方 2026 更新。地域拆分不自动猜测。
- [eBird 官方导入要求](https://support.ebird.org/en/support/solutions/articles/48000907878-upload-spreadsheet-data-to-ebird)
- [官方分类名录](https://www.birds.cornell.edu/clementschecklist/download/)
- [commonBird](https://github.com/CKRainbow/commonBird)
- [名称匹配及沙锥特例的实测记录](https://github.com/Zoziologie/ornitho2ebird/issues/38)

第三方库许可保存在 `research/LICENSE-*.txt`。发布包不包含个人观察文件、地点缓存或账号凭证。

仓库原有 `birdreport_to_ebird.py` 保留作历史版本，当前发布入口为 `index.html`。
