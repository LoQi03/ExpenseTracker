# A build kontextusa a repó gyökere: docker build -f apps/web/Dockerfile .
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace web --workspace @expensetracker/shared --include-workspace-root
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w @expensetracker/shared && npm run build -w web

FROM nginx:1.29-alpine
# Saját aláírású tanúsítvány a helyi HTTPS-hez (élesben valódi tanúsítvány kell).
RUN apk add --no-cache openssl   && mkdir -p /etc/nginx/certs   && openssl req -x509 -nodes -newkey rsa:2048 -days 3650 -subj "/CN=expensetracker.local"      -keyout /etc/nginx/certs/key.pem -out /etc/nginx/certs/cert.pem   && apk del openssl
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist/web/browser /usr/share/nginx/html
EXPOSE 80 443
