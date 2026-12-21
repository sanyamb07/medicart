# Multi-stage build: compile a static binary, then run it in a minimal image.
# Migrations are embedded via go:embed, so the final image needs nothing but
# the binary itself.

FROM golang:1.26.12-alpine AS build
WORKDIR /src

RUN apk add --no-cache git

COPY go.mod go.sum ./
RUN go mod download

COPY . .
# The API, plus the seed tool used once to create the first staff account
# (infra/scripts/create-admin.sh). GOOS only: the target CPU is whatever the
# build host is, so the same Dockerfile builds natively on x86 and ARM.
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/seed ./cmd/seed && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/catalog-sync ./cmd/catalog-sync

FROM alpine:3.20
# vips-tools makes the WebP copies of uploaded product photos.
RUN apk add --no-cache ca-certificates vips-tools && \
    adduser -D -H -u 10001 medicart
WORKDIR /app
COPY --from=build /out/api /out/seed /out/catalog-sync /app/
RUN mkdir -p /app/.localstorage && chown -R medicart /app

USER medicart
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD ["/app/api", "-healthcheck"]
ENTRYPOINT ["/app/api"]
