# syntax=docker/dockerfile:1
# SPDX-FileCopyrightText: 2025 Pagefault Games
# SPDX-FileContributor: domagoj03
#
# SPDX-License-Identifier: AGPL-3.0-only
ARG NODE_VERSION=22.14
ARG OS=alpine

FROM node:${NODE_VERSION}-${OS}

ARG OS

# Create non-root user and install git (distros differ)
RUN if [ "$OS" = "alpine" ]; then \
        addgroup -S appgroup && adduser -S appuser -G appgroup -h /home/appuser && \
        apk add --no-cache git; \
    else \
        groupadd -r appgroup && useradd -r -g appgroup -m -d /home/appuser appuser && \
        apt-get update && apt-get install -y --no-install-recommends git && \
        rm -rf /var/lib/apt/lists/*; \
    fi && \
    mkdir -p /home/appuser/.cache && \
    chown -R appuser:appgroup /home/appuser

# Set working directory
WORKDIR /app

# Enable and prepare pnpm
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate

COPY . .

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Install all dependencies
RUN --mount=type=cache,target=/home/appuser/.pnpm-store \
    pnpm install --frozen-lockfile && \
    rm -rf /home/appuser/.pnpm-store/*

# Change ownership
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Set environment variables
ENV VITE_BYPASS_LOGIN=1 \
    VITE_BYPASS_TUTORIAL=0 \
    NEXT_TELEMETRY_DISABLED=1 \
    PNP_HOME=/home/appuser/.shrc \
    HOME=/home/appuser \
    XDG_CACHE_HOME=/home/appuser/.cache \
    COREPACK_HOME=/home/appuser/.cache/node/corepack \
    NODE_ENV=development \
    PORT=8000

# Expose port
EXPOSE $PORT

# Start the app in development mode
CMD ["pnpm", "run", "start:podman"]
