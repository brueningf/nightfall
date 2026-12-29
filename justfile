default:
  @just --list

# Install dependencies and start Vite dev server
dev:
  pnpm install --frozen-lockfile
  pnpm dev

# Build production bundle
build:
  pnpm build

# Preview production build
preview:
  pnpm preview

# Run tests
test:
  pnpm test

# Type-check without emitting
typecheck:
  pnpm typecheck

# Run ESLint
lint:
  pnpm lint

# Format code
fmt:
  @echo "Add formatter if configured"

# Start Docker services
up:
  docker compose up -d

# Stop Docker services
down:
  docker compose down

# Remove build and cache artifacts
clean:
  rm -rf node_modules dist
