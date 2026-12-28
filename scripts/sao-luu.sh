#!/usr/bin/env bash
# Sao lưu database, tài khoản và ảnh thành một file đã mã hóa.
# Dùng: BACKUP_PASSWORD=... bash scripts/sao-luu.sh <thư-mục-lưu> [mã-project-Supabase]
# Không có mã project thì sao lưu Supabase ở máy. Cách dùng: docs/RUNBOOK.md
set -euo pipefail

out_dir=${1:?Thiếu thư mục lưu}
root=$(git rev-parse --show-toplevel)
export SUPABASE_WORKDIR=${SUPABASE_WORKDIR:-$root}
supabase() { "$root/node_modules/.bin/supabase" "$@" --agent no; }
target=()
[ -n "${2:-}" ] && target=("--remote=$2")
: "${BACKUP_PASSWORD:?Thiếu BACKUP_PASSWORD}"

mkdir -p "$out_dir"
out_dir=$(cd "$out_dir" && pwd)
if git -C "$out_dir" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Không lưu bản sao lưu trong repo: $out_dir" >&2
  exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/sao-luu/anh"
# Trên Windows, lệnh chép ảnh hiểu nhầm C:/... là địa chỉ mạng, nên phải dùng đường dẫn tương đối.
cd "$tmp/sao-luu"

supabase db dump "${target[@]}" --data-only --schema public,auth >du-lieu.sql
grep -q 'INSERT INTO "public"."categories"' du-lieu.sql || {
  echo "File dữ liệu trống hoặc thiếu bảng, dừng lại." >&2
  exit 1
}

for bucket in san-pham doi-tra; do
  # Kho chưa có file nào thì lệnh chép báo lỗi, nên hỏi trước.
  files=$(supabase storage ls "ss:///$bucket/" "${target[@]}" --experimental)
  if [ -n "$files" ]; then
    supabase storage cp -r -j 30 "ss:///$bucket" anh "${target[@]}" --experimental >/dev/null 2>"$tmp/loi.txt" || {
      tail -3 "$tmp/loi.txt" >&2
      exit 1
    }
  fi
done

name="bittersweet-$(date -u +%Y%m%d-%H%M%S).tar.gz.gpg"
tar -C "$tmp" -czf - sao-luu |
  gpg --batch --quiet --symmetric --cipher-algo AES256 --pinentry-mode loopback \
    --passphrase-fd 3 --output "$out_dir/$name" 3<<<"$BACKUP_PASSWORD"

echo "Đã sao lưu: $out_dir/$name ($(find anh -type f | wc -l | tr -d ' ') ảnh và âm thanh)"
