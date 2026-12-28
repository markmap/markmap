#!/bin/sh
set -e

changeset version

# Changesets skips the root package. All packages share one version, so copy it from any of them.
version=$(node -p "require('./packages/core/package.json').version")
npm pkg set version="$version"

pnpm install --lockfile-only
