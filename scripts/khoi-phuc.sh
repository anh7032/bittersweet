#!/usr/bin/env bash
# Khôi phục bản sao lưu vào một Supabase MỚI, đã chạy đủ migration và chưa có đơn, tài khoản.
# Dùng: BACKUP_PASSWORD=... RESTORE_DB_URL=... bash scripts/khoi-phuc.sh <file.gpg> <địa-chỉ-API>
# Cần Docker. Cách dùng: docs/RUNBOOK.md
set -euo pipefail

file=${1:?Thiếu file sao lưu}
api_url=${2:?Thiếu địa chỉ API, ví dụ https://abc.supabase.co}
api_url=${api_url%/}
: "${BACKUP_PASSWORD:?Thiếu BACKUP_PASSWORD}"
: "${RESTORE_DB_URL:?Thiếu RESTORE_DB_URL}"
export RESTORE_DB_URL

target=()
[[ $api_url =~ ^https://([a-z]+)\.supabase\.co$ ]] && target=("--remote=${BASH_REMATCH[1]}")

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
psql() {
  docker run --rm -i -e RESTORE_DB_URL postgres:17-alpine \
    sh -c 'exec psql "$RESTORE_DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"' psql "$@"
}

gpg --batch --quiet --decrypt --pinentry-mode loopback --passphrase-fd 3 \
  "$file" 3<<<"$BACKUP_PASSWORD" | tar -C "$tmp" -xzf -

used=$(psql -At <<<'select (select count(*) from public.orders) + (select count(*) from auth.users)')
if [ "$used" != 0 ]; then
  echo "Database này đã có đơn hoặc tài khoản, không ghi đè." >&2
  exit 1
fi

root=$(git rev-parse --show-toplevel)
export SUPABASE_WORKDIR=${SUPABASE_WORKDIR:-$root}
# Chép ảnh trước, dữ liệu sau cùng: hỏng ở bước nào cũng chạy lại được từ đầu.
# Trên Windows, lệnh chép ảnh hiểu nhầm C:/... là địa chỉ mạng, nên phải dùng đường dẫn tương đối.
cd "$tmp/sao-luu/anh"
for bucket in *; do
  [ -d "$bucket" ] || continue
  "$root/node_modules/.bin/supabase" storage cp -r -j 30 "$bucket" ss:/// "${target[@]}" \
    --experimental --agent no >/dev/null 2>"$tmp/loi.txt" || {
    tail -3 "$tmp/loi.txt" >&2
    exit 1
  }
done

# Chung một giao dịch: hỏng giữa chừng thì database mới vẫn như chưa động vào.
{
  cat <<'SQL'
do $$
begin
  execute (
    select 'truncate ' || string_agg(format('public.%I', tablename), ', ')
    from pg_tables where schemaname = 'public'
  );
end $$;
SQL
  cat "$tmp/sao-luu/du-lieu.sql"
  # Link ảnh ghi kèm địa chỉ Supabase cũ, phải trỏ sang project mới.
  cat <<'SQL'
update public.media
set url = regexp_replace(url, '^https?://[^/]+(/storage/v1/object/public/)', :'api_url' || '\1');
SQL
} | psql --single-transaction -v api_url="$api_url" >/dev/null

psql <<'SQL'
select
  (select count(*) from public.orders) as so_don,
  (select coalesce(sum(total), 0) from public.orders) as tong_tien_don,
  (select count(*) from public.products) as san_pham,
  (select coalesce(sum(stock), 0) from public.variants) as tong_ton,
  (select coalesce(sum(reserved), 0) from public.variants) as dang_giu,
  (select count(*) from auth.users) as tai_khoan,
  (select count(*) from storage.objects) as file;
SQL
