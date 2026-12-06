# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_URL=""
ARG OPENAPI_URL=""
ENV VITE_API_URL=$VITE_API_URL

COPY package.json openapi-ts.config.ts ./
RUN npm install

COPY tsconfig.json tsconfig.app.json vite.config.ts index.html ./
COPY src ./src

# Fetch latest OpenAPI spec from live backend if OPENAPI_URL or VITE_API_URL is set
RUN SPEC_URL="${OPENAPI_URL:-${VITE_API_URL:+${VITE_API_URL}/api/docs-json}}" && \
    if [ -n "$SPEC_URL" ]; then \
      echo "Fetching OpenAPI spec from $SPEC_URL" && \
      OPENAPI_URL="$SPEC_URL" npm run codegen || echo "Warning: OpenAPI fetch failed, using committed SDK"; \
    fi && \
    npm run build

FROM nginx:1.27-alpine AS runner

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
