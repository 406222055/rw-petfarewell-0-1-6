# rw-petfarewell 宠物善终服务管理系统

`rw-petfarewell` 是面向宠物善终机构的全栈 Web 服务，用于完成从家属咨询登记、宠物信息记录、服务预约、套餐下单、收款、状态推进到关怀跟进的最小业务闭环。

## 目录结构

```text
rw-petfarewell/
  frontend/              前端静态页面
    index.html
    styles.css
    app.js
  backend/               Node.js 后端服务
    server.js
    package.json
    data/store.json      本地 JSON 数据
  schema.sql             数据库建表脚本
  README.md
```

## 启动方式

进入后端目录启动服务：

```bash
cd rw-petfarewell/backend
npm start
```

启动后访问：

```text
http://localhost:4177
```

如需修改端口：

```bash
PORT=4180 npm start
```

Windows PowerShell 可使用：

```powershell
$env:PORT=4180; npm start
```

## 主要功能

- 运营概览：查看进行中订单、今日预约、已收金额和待收金额。
- 新增预约：登记家属信息、宠物信息、预约时间、接送方式、告别间、套餐和预约收款。
- 服务订单：查看订单对应的家属、宠物、套餐、预约时间、收款和待收情况。
- 状态推进：把订单从已预约推进到接宠、告别、火化、骨灰待领取、完成或取消。
- 收款记录：记录定金、尾款或补款，并自动更新订单待收金额。
- 关怀跟进：记录家属关怀、交接事项和纪念品进度。

## 数据说明

当前版本使用 `backend/data/store.json` 做本地持久化，适合演示和单机试用。`schema.sql` 提供了客户、宠物、订单、付款和跟进记录的数据库结构，后续可以迁移到 MySQL、PostgreSQL 或 SQLite。

## 注意事项

- 当前后端未接入登录和权限控制，不建议直接暴露到公网。
- 本地 JSON 数据没有并发写入保护，适合单人试用或原型验证。
- 前端由后端同源托管，不需要单独启动前端服务。
