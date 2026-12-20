FROM node:24-alpine AS web
RUN --mount=type=bind,source=frontend,target=/ui,rw \
    cd /ui && npm ci && npm run build && cp -r dist /web && chmod -R a+rX /web

FROM golang:1.25-alpine AS builder
RUN --mount=type=bind,source=backend,target=/src \
    cd /src && CGO_ENABLED=0 go build -o /glen-api ./cmd/api && chmod 755 /glen-api

FROM alpine:3.23
RUN apk add --no-cache poppler-utils tesseract-ocr tesseract-ocr-data-eng
WORKDIR /app
COPY --from=builder /glen-api .
COPY --from=web /web ./web
ENV WEB_DIR=/app/web
USER 65534
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --retries=3 CMD wget -Y off -qO- http://127.0.0.1:8080/api/config || exit 1
CMD ["./glen-api"]
