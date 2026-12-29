# 云见 · 以言落笔，以码成画

在水墨手卷里浏览三维、游戏、影像与网站作品。梅兰竹菊折屏引入四类作品，木窗后是可以翻看的图册、短片与交互场景。

仓库包含 React 前端、Express 服务、SQLite 初始化数据、13 件作品的展示素材、6 段视频和 3 个可直接打开的三维演示（狐靈堂、太和殿、鹈鹕环岛记）。在「兰 · 网站」中打开「云鬓录」可前往[国风发型图鉴](http://121.43.232.89/)在线体验，渲染和交互代码见 [Hair 仓库](https://github.com/YYYYunjian/Hair)。

## 本地运行

使用 Node.js 24 和 npm。在项目根目录执行以下命令。

```sh
npm ci
npm run dev
```

浏览器打开 [本地作品站](http://127.0.0.1:5173)。开发服务器默认将 `/api` 和 `/uploads` 转到 5180 端口。首次本地启动会在根目录的 `.env` 里生成管理口令，请妥善保存。

## 部署到服务器

将域名根路径交给一个 Node 服务。Express 同时提供前端页面、作品文件、接口与上传内容。作品列表、留言和管理后台需要运行服务端，仅发布 `dist/` 到静态托管会缺少这些功能。

### Docker

在仓库根目录执行以下命令。示例使用 Bash，生成的口令文件保存在本机，后续更新请复用该文件。

```sh
docker build -t yunjian .
# 仅首次创建，已有口令文件时跳过
(umask 077 && set -C && token=$(openssl rand -hex 32) && echo "ADMIN_TOKEN=$token" > .env.production)
docker run -d --name yunjian --restart unless-stopped \
  --env-file .env.production -p 127.0.0.1:5180:5180 \
  -v yunjian-data:/app/data yunjian
```

访问 [本机生产服务](http://127.0.0.1:5180)，或由宿主机反向代理转发 HTTPS 请求。容器以 `node` 用户运行，需要提前提供非空的 `ADMIN_TOKEN`。使用托管平台时，将该值配置为私密环境变量，挂载可写的持久卷到 `/app/data`，将健康检查路径设为 `/api/health`。

### 直接运行 Node.js

```sh
npm ci --include=dev
npm test
npm run build
npm start
```

构建阶段需要开发依赖。启动前在环境变量或项目根目录的 `.env` 中配置正式环境，字段见 [配置示例](.env.example)。

| 变量 | 用途 |
| --- | --- |
| `ADMIN_TOKEN` | 管理口令。生产环境使用随机长字符串，仅供服务端和管理员使用 |
| `HOST` | 默认 `127.0.0.1`，容器内默认 `0.0.0.0` |
| `PORT` | 默认 `5180`，可由托管平台指定 |
| `DATA_DIR` | SQLite 和上传目录的共同根路径，默认 `./data`，容器内为 `/app/data` |
| `TRUST_PROXY` | 默认 `0`。仅在所有请求均经过一层可信反向代理且代理正确设置客户端地址时用 `1` |

反向代理需保留视频的 Range 请求。后台单次上传上限为 60 MiB，如需上传大视频，请一并配置代理的请求体上限。

## 内容与维护

- `/studio` 管理作品、站点资料和留言。仅在本机或 HTTPS 下输入管理口令。
- `/api/health` 检查服务状态，`/api/works` 查看作品列表。接口说明见 [API 文档](docs/API.md) 和站内 `/docs`。
- 首次启动会从 [初始作品](server/seed.js) 写入数据库。旧库升级时会补录一次「云鬓录」。如果已经有标识为 `yunbinlu` 的作品，将保留原有内容。后续启动不会恢复后台删掉的作品。建议使用单实例和固定数据卷，停服后备份整个 `DATA_DIR`，包括数据库和 `uploads/`。
- `npm test` 运行隔离的 API 测试。`npm run docs` 重新生成接口文档。字体及 Three.js 许可见 [public/licenses](public/licenses)。
