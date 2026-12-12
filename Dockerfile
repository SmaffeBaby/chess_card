# syntax=docker/dockerfile:1
FROM rust:1.93-bookworm AS dev
RUN rustup component add rustfmt
WORKDIR /app

FROM node:24-bookworm-slim AS web-build
WORKDIR /web
COPY apps/web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY apps/web/ ./
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY
RUN npm run build

FROM dev AS server-build
COPY Cargo.toml Cargo.lock ./
COPY apps/server ./apps/server
COPY crates ./crates
RUN --mount=type=cache,id=chess-cargo-registry,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,id=chess-release-target,target=/app/target,sharing=locked \
    cargo build --release --locked -j 2 -p chess-server && cp /app/target/release/chess-server /usr/local/bin/chess-server

FROM debian:bookworm-slim AS production
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates stockfish && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=server-build /usr/local/bin/chess-server /usr/local/bin/chess-server
COPY --from=web-build /web/dist /app/public
ENV PORT=3000 STATIC_DIR=/app/public STOCKFISH_PATH=/usr/games/stockfish
USER 10001:10001
EXPOSE 3000
CMD ["chess-server"]
