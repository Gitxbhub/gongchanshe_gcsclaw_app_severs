# ============================================================
# GCSClaw 后端镜像
# 基础镜像使用 node:20-slim（Debian / glibc）。
# 不用 alpine：Prisma 的 Query Engine 在 musl 上存在兼容问题，
# 会导致 prisma generate / 运行时报 "Cannot find module" 或引擎缺失。
# ============================================================
FROM node:20-slim

# 工作目录
WORKDIR /app

# 生产环境
ENV NODE_ENV=production

# 兜底数据库路径（compose 会用 environment 覆盖为容器内持久化目录 /app/data）
# 仅当未通过 environment 注入 DATABASE_URL 时生效。
ENV DATABASE_URL="file:/app/data/gcsclaw.db"

# 安装运行时/健康检查所需的最小系统依赖。
# node:20-slim 默认不含 wget，而 docker-compose healthcheck 使用 wget 探测，
# 因此显式安装 wget 与 ca-certificates。
RUN apt-get update \
  && apt-get install -y --no-install-recommends wget ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# 先拷贝依赖清单，利用 Docker 层缓存（仅当 package*.json 变化时重新安装）。
COPY package*.json ./

# 安装全部依赖（含 devDependencies，prisma CLI 需要 devDependencies）。
RUN npm ci

# 拷贝源码与构建产物（node_modules / dist 已被 .dockerignore 排除）。
COPY . .

# 生成 Prisma client、编译 TS、创建数据目录。
RUN npx prisma generate \
  && npm run build \
  && mkdir -p /app/data

# 暴露服务端口
EXPOSE 3000

# 运行时：先对挂载卷执行 db push 落 schema（保证 SQLite 表结构落地），再启动服务。
# --skip-generate 避免重复生成；DATABASE_URL 已由 environment 指向 /app/data。
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/main.js"]
