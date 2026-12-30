default:
  @just --list

# Install dependencies and start Vite dev server
dev:
  pnpm install --frozen-lockfile
  pnpm dev

# Rebuild Rust/WASM simulation module
build-wasm:
  pnpm build:wasm

# Run Rust unit tests
test-rust:
  cargo test --manifest-path rust/Cargo.toml

# Run full verification suite (Rust tests + TS tests + typecheck + lint + build)
check:
  cargo test --manifest-path rust/Cargo.toml
  pnpm test
  pnpm typecheck
  pnpm lint
  pnpm build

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

# Start Docker services
up:
  docker compose up -d

# Stop Docker services
down:
  docker compose down

# Remove build and cache artifacts
clean:
  rm -rf node_modules dist rust/target
