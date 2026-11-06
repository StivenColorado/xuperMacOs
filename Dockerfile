FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb xauth ffmpeg python3 curl ca-certificates libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 libdrm2 libxkbfile1 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY app/package*.json ./
RUN npm ci
COPY app/ ./
CMD ["bash", "-c", "python3 scripts/generate-test-media.py && npm run check && npm test && (xvfb-run -a npx electron --no-sandbox --remote-debugging-port=9222 . >/tmp/electron.log 2>&1 & sleep 20; curl -s localhost:9222/json | grep -E '\"(title|url)\"'; grep -ciE 'error|exception' /tmp/electron.log || true; tail -5 /tmp/electron.log)"]
