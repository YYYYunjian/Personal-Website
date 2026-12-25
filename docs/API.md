# 云见作品站接口

版本 1.0.0。所有接口以 /api 开头，收发 JSON。出错时统一返回 { error: { code, message, fields? } }。标注「需口令」的接口须带请求头 Authorization: Bearer <管理口令>。

本文件由 `npm run docs` 从 `server/openapi.js` 生成，请勿手改。网页版见 `/docs`，机器可读版见 `/api/openapi.json`。

## 作品

### 作品列表

`GET /api/works`

按排序返回全部作品，条件可叠加。

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `category` | 查询 | string | 分类。可选：三维、影像、网站、游戏 |
| `tech` | 查询 | string | 技术名，须完全一致 |
| `q` | 查询 | string | 在标题、介绍与正文里查找 |

**200** 作品列表

```json
{
  "items": [
    {
      "id": 1,
      "slug": "hulingtang",
      "title": "狐靈堂",
      "category": "三维",
      "year": 2026,
      "frame": "moon",
      "summary": "把小说里的樱庭，一砖一瓦写成代码。",
      "description": "……",
      "features": [
        "九个机位，缓动运镜"
      ],
      "tech": [
        "Three.js",
        "GLSL"
      ],
      "cover": "/works/hulingtang.jpg",
      "gallery": [
        "/works/hulingtang-2.jpg"
      ],
      "video": "",
      "demoUrl": "/demos/hulingtang/index.html",
      "repoUrl": "",
      "featured": true,
      "sort": 10,
      "petals": 6,
      "createdAt": "2026-12-23T15:00:00Z",
      "updatedAt": "2026-12-23T15:00:00Z"
    }
  ],
  "total": 1
}
```

### 新增作品（需口令）

`POST /api/works`

必填 slug、title、category、year，其余可稍后补。

请求体：

```json
{
  "slug": "my-new-work",
  "title": "新作",
  "category": "网站",
  "year": 2026,
  "summary": "一句话介绍",
  "tech": [
    "React"
  ]
}
```

**201** 已创建

```json
{
  "id": 1,
  "slug": "hulingtang",
  "title": "狐靈堂",
  "category": "三维",
  "year": 2026,
  "frame": "moon",
  "summary": "把小说里的樱庭，一砖一瓦写成代码。",
  "description": "……",
  "features": [
    "九个机位，缓动运镜"
  ],
  "tech": [
    "Three.js",
    "GLSL"
  ],
  "cover": "/works/hulingtang.jpg",
  "gallery": [
    "/works/hulingtang-2.jpg"
  ],
  "video": "",
  "demoUrl": "/demos/hulingtang/index.html",
  "repoUrl": "",
  "featured": true,
  "sort": 10,
  "petals": 6,
  "createdAt": "2026-12-23T15:00:00Z",
  "updatedAt": "2026-12-23T15:00:00Z"
}
```

**401** 口令缺失或错误

**409** slug 已被占用

**422** 字段校验失败

### 作品详情

`GET /api/works/{slug}`

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `slug`（必填） | 路径 | string | 作品标识 |

**200** 作品

```json
{
  "id": 1,
  "slug": "hulingtang",
  "title": "狐靈堂",
  "category": "三维",
  "year": 2026,
  "frame": "moon",
  "summary": "把小说里的樱庭，一砖一瓦写成代码。",
  "description": "……",
  "features": [
    "九个机位，缓动运镜"
  ],
  "tech": [
    "Three.js",
    "GLSL"
  ],
  "cover": "/works/hulingtang.jpg",
  "gallery": [
    "/works/hulingtang-2.jpg"
  ],
  "video": "",
  "demoUrl": "/demos/hulingtang/index.html",
  "repoUrl": "",
  "featured": true,
  "sort": 10,
  "petals": 6,
  "createdAt": "2026-12-23T15:00:00Z",
  "updatedAt": "2026-12-23T15:00:00Z"
}
```

**404** 不存在

### 修改作品（需口令）

`PATCH /api/works/{slug}`

只传要改的字段。

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `slug`（必填） | 路径 | string | 作品标识 |

请求体：

```json
{
  "summary": "新的介绍",
  "featured": true
}
```

**200** 修改后的作品

```json
{
  "id": 1,
  "slug": "hulingtang",
  "title": "狐靈堂",
  "category": "三维",
  "year": 2026,
  "frame": "moon",
  "summary": "把小说里的樱庭，一砖一瓦写成代码。",
  "description": "……",
  "features": [
    "九个机位，缓动运镜"
  ],
  "tech": [
    "Three.js",
    "GLSL"
  ],
  "cover": "/works/hulingtang.jpg",
  "gallery": [
    "/works/hulingtang-2.jpg"
  ],
  "video": "",
  "demoUrl": "/demos/hulingtang/index.html",
  "repoUrl": "",
  "featured": true,
  "sort": 10,
  "petals": 6,
  "createdAt": "2026-12-23T15:00:00Z",
  "updatedAt": "2026-12-23T15:00:00Z"
}
```

**401** 口令缺失或错误

**404** 不存在

**409** slug 已被占用

**422** 字段校验失败

### 删除作品（需口令）

`DELETE /api/works/{slug}`

收到的花瓣一并删除，已上传的图片文件会保留。

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `slug`（必填） | 路径 | string | 作品标识 |

**204** 已删除

**401** 口令缺失或错误

**404** 不存在

### 赠一瓣樱花

`POST /api/works/{slug}/petals`

相当于点赞。同一访客对同一作品只计一次，重复请求返回 added: false。

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `slug`（必填） | 路径 | string | 作品标识 |

请求体：

```json
{
  "visitorId": "3f0c9a52-7a1e-4d0b-9f55-0c1b7c1d2e3f"
}
```

**200** 当前花瓣数

```json
{
  "petals": 7,
  "added": true
}
```

**404** 不存在

**422** 字段校验失败

**429** 过于频繁

## 留笺

### 留言列表

`GET /api/messages`

从新到旧。翻页时把上次返回的 nextBefore 作为 before 传入。

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `limit` | 查询 | integer | 每页条数，1 至 50，默认 12 |
| `before` | 查询 | integer | 只取编号小于它的留言 |

**200** 留言

```json
{
  "items": [
    {
      "id": 1,
      "name": "过客",
      "content": "樱花开得真好。",
      "createdAt": "2026-12-23T15:00:00Z"
    }
  ],
  "total": 1,
  "nextBefore": null
}
```

### 写一张留言

`POST /api/messages`

立即公开。同一地址十分钟内最多五条。

请求体：

```json
{
  "name": "过客",
  "content": "樱花开得真好。"
}
```

**201** 已写入

```json
{
  "id": 1,
  "name": "过客",
  "content": "樱花开得真好。",
  "createdAt": "2026-12-23T15:00:00Z"
}
```

**422** 字段校验失败

**429** 过于频繁

### 删除留言（需口令）

`DELETE /api/messages/{id}`

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `id`（必填） | 路径 | integer | 留言编号 |

**204** 已删除

**401** 口令缺失或错误

**404** 不存在

## 站点

### 站点资料

`GET /api/site`

**200** 资料

```json
{
  "name": "云见",
  "tagline": "以言落笔，以码成画",
  "bio": "……",
  "email": "",
  "github": "",
  "bilibili": ""
}
```

### 修改站点资料（需口令）

`PATCH /api/site`

只传要改的字段。联系方式留空则页面不显示。

请求体：

```json
{
  "email": "hello@example.com"
}
```

**200** 修改后的资料

```json
{
  "name": "云见",
  "tagline": "以言落笔，以码成画",
  "bio": "……",
  "email": "",
  "github": "",
  "bilibili": ""
}
```

**401** 口令缺失或错误

**422** 字段校验失败

### 服务状态

`GET /api/health`

**200** 正常

```json
{
  "status": "ok"
}
```

## 管理

### 上传图片或短片（需口令）

`POST /api/uploads`

请求体直接放文件内容，不用表单。支持 JPG、PNG、WebP、MP4，最大 60 MB，以文件实际内容判断类型。

**201** 文件地址

```json
{
  "url": "/uploads/9b2f6c1e.jpg"
}
```

**401** 口令缺失或错误

**413** 文件过大

**415** 类型不支持

### 校验管理口令（需口令）

`GET /api/admin/session`

**200** 口令有效

```json
{
  "ok": true
}
```

**401** 口令缺失或错误

**429** 过于频繁

## 数据结构

### Work

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | integer |  |
| `slug` | string | 唯一标识，用于网址 |
| `title` | string | 作品名，最多 40 字 |
| `category` | string | 分类。可选：三维、影像、网站、游戏 |
| `year` | integer | 年份 |
| `frame` | string | 首页窗形：月洞、扇面、横幅、海棠、八方、立轴。可选：moon、fan、album、begonia、octagon、scroll |
| `summary` | string | 一句话介绍，最多 80 字 |
| `description` | string | 正文，空行分段 |
| `features` | string[] | 看点 |
| `tech` | string[] | 所用技术 |
| `cover` | string | 封面地址 |
| `gallery` | string[] | 更多图片地址 |
| `video` | string | 短片地址，可为空 |
| `demoUrl` | string | 在线体验地址，可为空 |
| `repoUrl` | string | 源码地址，可为空 |
| `featured` | boolean | 是否为代表作 |
| `sort` | integer | 排序，越小越靠前 |
| `petals` | integer | 收到的花瓣数 |
| `createdAt` | string | 创建时间，UTC |
| `updatedAt` | string | 修改时间，UTC |

### WorkInput

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `slug` | string | 唯一标识，用于网址 |
| `title` | string | 作品名，最多 40 字 |
| `category` | string | 分类。可选：三维、影像、网站、游戏 |
| `year` | integer | 年份 |
| `frame` | string | 首页窗形：月洞、扇面、横幅、海棠、八方、立轴。可选：moon、fan、album、begonia、octagon、scroll |
| `summary` | string | 一句话介绍，最多 80 字 |
| `description` | string | 正文，空行分段 |
| `features` | string[] | 看点 |
| `tech` | string[] | 所用技术 |
| `cover` | string | 封面地址 |
| `gallery` | string[] | 更多图片地址 |
| `video` | string | 短片地址，可为空 |
| `demoUrl` | string | 在线体验地址，可为空 |
| `repoUrl` | string | 源码地址，可为空 |
| `featured` | boolean | 是否为代表作 |
| `sort` | integer | 排序，越小越靠前 |

### Message

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | integer |  |
| `name` | string | 落款 |
| `content` | string | 内容 |
| `createdAt` | string | 时间，UTC |

### Site

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | string | 名字 |
| `tagline` | string | 题句 |
| `bio` | string | 自述 |
| `email` | string | 邮箱 |
| `github` | string | GitHub 主页 |
| `bilibili` | string | 哔哩哔哩主页 |

### Error

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `error` | object |  |
