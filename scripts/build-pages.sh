#!/usr/bin/env bash
set -euo pipefail

output_dir=${1:-dist}
npm run build -- --base /turborace/ --outDir "$output_dir"

# Pages serves directory indexes for direct visits and reloads of the Admin page.
mkdir -p "$output_dir/admin"
cp "$output_dir/index.html" "$output_dir/admin/index.html"
