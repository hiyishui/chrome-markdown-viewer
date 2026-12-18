# Markdown Viewer

在 Chrome 中预览和编辑 `.md`、`.markdown` 文件。预览支持常见 Markdown 语法、Mermaid 流程图和时序图。

## 安装扩展

1. 打开 `chrome://extensions`，开启「开发者模式」。
2. 点击「加载已解压的扩展程序」，选择本仓库目录。更新扩展代码后，在 Markdown Viewer 卡片上点「重新加载」。
3. 打开 Markdown Viewer 的「详情」，开启「允许访问文件网址」。

## 设置或更换保存目录

保存原文件需要 macOS、Google Chrome 和 Node.js 22 或更新版本。

保存范围由 [`native/install.mjs`](native/install.mjs) 的第一个参数指定，包含该目录及其子目录。脚本将目录写入 `~/Library/Application Support/Markdown Viewer/markdown-viewer-host`。每次运行会替换上次设置。

1. 在终端执行以下命令，配置当前使用的 `ppkb/articles`。下次更换目录时，把最后一行的目录换成新目录的绝对路径，再执行同一组命令。例如换到 `pkb/articles` 时，把路径中的 `ppkb` 改为 `pkb`。

   ```sh
   cd "$HOME/Code/github/hiyishui/tools/chrome-markdown-viewer"
   node native/install.mjs "$HOME/Code/github/hiyishui/kb/ppkb/articles"
   ```

2. 核对输出的 `Allowed folder:` 是否指向目标目录。如果脚本输出的扩展 ID 与 `chrome://extensions` 中显示的不同，重跑安装命令，在目录参数后加上 Chrome 显示的 ID。
3. 在 Chrome 地址栏打开目标目录里的 Markdown 文件。已打开的标签页先处理手头的草稿，再刷新。

## 编辑和保存

1. 在 Chrome 地址栏输入 UTF-8 Markdown 文件的绝对路径。
2. 点击右上角的 **Edit** 开始编辑，点 **Preview** 查看预览。
3. 点 **Save** 或按 **⌘S** 保存回原文件，无需再选文件。如果磁盘文件已被其他程序改动，扩展会保留草稿并提示冲突。
