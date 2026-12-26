-- Yêu cầu đổi trả: bảng yêu cầu, món trả, lý do, trạng thái, ảnh riêng tư
-- và 4 hàm chỉ service_role gọi (create_return_request, review_return,
-- receive_return, mark_refunded). Mọi hàm tự kiểm vai trò người làm, khóa
-- orders trước rồi variants theo id như change_order_status, ghi tồn và lịch sử
-- trong cùng một giao dịch.
--
-- Nhận lại hàng và hoàn tiền là hai bước: receive_return cộng tồn cho phần bán
-- lại được (hàng hỏng chỉ ghi số lượng), mark_refunded chỉ ghi sổ hoàn tiền,
-- không tự chuyển tiền và không đụng tồn.

alter type public.stock_move_reason add value if not exists 'doi_tra';

create type public.return_status as enum (
  'cho_duyet',
  'da_duyet',
  'tu_choi',
  'da_nhan_hang',
  'da_hoan_tien'
);

create type public.return_reason as enum (
  'loi_ky_thuat',
  'giao_sai',
  'hu_khi_giao',
  'doi_y',
  'khac'
);

create type public.refund_method as enum ('chuyen_khoan', 'tien_mat');

create table public.return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  reason public.return_reason not null,
  description text not null check (char_length(btrim(description)) between 1 and 1000),
  status public.return_status not null default 'cho_duyet',
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 3),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  received_by uuid references auth.users (id) on delete set null,
  received_at timestamptz,
  receive_note text,
  refund_amount integer check (refund_amount >= 0),
  refund_method public.refund_method,
  refunded_by uuid references auth.users (id) on delete set null,
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_request_id uuid not null references public.return_requests (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  restock_quantity integer check (restock_quantity >= 0),
  damaged_quantity integer check (damaged_quantity >= 0),
  constraint return_items_request_order_item_key unique (return_request_id, order_item_id),
  constraint return_items_quantities_check check (
    (restock_quantity is null and damaged_quantity is null)
    or (
      restock_quantity is not null
      and damaged_quantity is not null
      and restock_quantity + damaged_quantity = quantity
    )
  )
);

create index return_requests_order_id_created_idx
  on public.return_requests (order_id, created_at desc, id desc);
create index return_requests_status_created_idx
  on public.return_requests (status, created_at desc, id desc);
-- Mỗi đơn chỉ một yêu cầu đang mở; yêu cầu đã từ chối hoặc đã hoàn tiền thì đóng.
create unique index return_requests_one_open_per_order_idx
  on public.return_requests (order_id)
  where status in ('cho_duyet', 'da_duyet', 'da_nhan_hang');
create index return_items_request_idx on public.return_items (return_request_id);
create index return_items_order_item_idx on public.return_items (order_item_id);

alter table public.return_requests enable row level security;
alter table public.return_items enable row level security;

revoke all on table public.return_requests, public.return_items
  from public, anon, authenticated;
grant select, insert, update, delete on table public.return_requests, public.return_items
  to service_role;

-- Ảnh khách gửi kèm yêu cầu: bucket riêng tư, chỉ service_role đọc/ghi.
-- Nhân viên xem ảnh bằng link ký có hạn ngắn do server tạo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'doi-tra',
  'doi-tra',
  false,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Khách gửi yêu cầu đổi trả. Chỉ nhận đơn hoan_tat, còn trong 7 ngày kể từ
-- lúc chuyển sang hoan_tat (lấy từ order_events), số lượng không vượt đã mua
-- trừ đã trả trước đó. Sửa điện thoại và chủ đơn trả cùng một câu khi sai.
create function public.create_return_request(
  p_order_id uuid,
  p_phone text,
  p_user_id uuid,
  p_reason public.return_reason,
  p_description text,
  p_photo_paths text[],
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_order public.orders%rowtype;
  v_phone text;
  v_description text;
  v_paths text[];
  v_photo text;
  v_completed_at timestamptz;
  v_request_id uuid;
  v_item record;
  v_order_item record;
  v_returned integer;
begin
  if p_order_id is null then
    raise exception 'Không tìm thấy đơn hàng khớp thông tin xác minh'
      using errcode = 'P0001';
  end if;

  if p_reason is null then
    raise exception 'Lý do đổi trả không hợp lệ' using errcode = '22023';
  end if;

  v_description := btrim(coalesce(p_description, ''));
  if v_description = '' then
    raise exception 'Cần mô tả tình trạng hàng cần đổi trả' using errcode = '22023';
  end if;
  if char_length(v_description) > 1000 then
    raise exception 'Mô tả tối đa 1000 ký tự' using errcode = '22023';
  end if;

  v_paths := coalesce(p_photo_paths, array[]::text[]);
  if cardinality(v_paths) > 3 then
    raise exception 'Tối đa 3 ảnh cho một yêu cầu đổi trả' using errcode = '22023';
  end if;
  foreach v_photo in array v_paths loop
    if v_photo is null or btrim(v_photo) = '' or char_length(v_photo) > 300 then
      raise exception 'Đường dẫn ảnh không hợp lệ' using errcode = '22023';
    end if;
  end loop;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Yêu cầu đổi trả phải có ít nhất một món' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as e
    where jsonb_typeof(e) <> 'object'
      or (e->>'orderItemId') is null
      or (e->>'orderItemId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or (e->>'quantity') is null
      or (e->>'quantity') !~ '^[1-9][0-9]{0,5}$'
  ) then
    raise exception 'Món đổi trả không hợp lệ' using errcode = '22023';
  end if;

  if (
    select count(*)
    from jsonb_array_elements(p_items) as e
  ) <> (
    select count(distinct e->>'orderItemId')
    from jsonb_array_elements(p_items) as e
  ) then
    raise exception 'Món đổi trả không hợp lệ' using errcode = '22023';
  end if;

  -- Đưa số điện thoại Việt Nam về dạng 0xxxxxxxxx giống normalizePhone ở web.
  v_phone := regexp_replace(coalesce(p_phone, ''), '[\s.()-]', '', 'g');
  if left(v_phone, 3) = '+84' then
    v_phone := '0' || substr(v_phone, 4);
  elsif left(v_phone, 2) = '84' and char_length(v_phone) = 11 then
    v_phone := '0' || substr(v_phone, 3);
  end if;

  -- Khóa đơn trước như mọi hàm đổi đơn/tồn kho.
  select * into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đơn hàng khớp thông tin xác minh'
      using errcode = 'P0001';
  end if;

  -- Sai đơn, sai số điện thoại hay không đúng chủ đơn đều báo cùng một câu.
  if not (
    (p_user_id is not null and v_order.user_id = p_user_id)
    or (v_phone <> '' and v_order.recipient_phone = v_phone)
  ) then
    raise exception 'Không tìm thấy đơn hàng khớp thông tin xác minh'
      using errcode = 'P0001';
  end if;

  if v_order.status <> 'hoan_tat' then
    raise exception 'Chỉ đơn đã hoàn tất mới được yêu cầu đổi trả'
      using errcode = 'P0001';
  end if;

  select oe.created_at
  into v_completed_at
  from public.order_events oe
  where oe.order_id = p_order_id
    and oe.to_status = 'hoan_tat'
  order by oe.created_at desc, oe.id desc
  limit 1;

  if v_completed_at is null then
    raise exception 'Không tìm thấy mốc hoàn tất đơn hàng' using errcode = 'P0001';
  end if;

  -- Đúng mốc hết hạn 7 ngày thì từ chối.
  if v_now >= v_completed_at + interval '7 days' then
    raise exception 'Đã quá thời hạn 7 ngày để yêu cầu đổi trả'
      using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.return_requests rr
    where rr.order_id = p_order_id
      and rr.status in ('cho_duyet', 'da_duyet', 'da_nhan_hang')
  ) then
    raise exception 'Đơn này đang có yêu cầu đổi trả chưa xử lý xong'
      using errcode = 'P0001';
  end if;

  for v_item in
    select
      (e->>'orderItemId')::uuid as order_item_id,
      (e->>'quantity')::integer as quantity
    from jsonb_array_elements(p_items) as e
    order by 1
  loop
    select oi.id, oi.quantity
    into v_order_item
    from public.order_items oi
    where oi.id = v_item.order_item_id
      and oi.order_id = p_order_id;

    if not found then
      raise exception 'Món không thuộc đơn hàng này' using errcode = 'P0001';
    end if;

    select coalesce(sum(ri.quantity), 0)::integer
    into v_returned
    from public.return_items ri
    join public.return_requests rr on rr.id = ri.return_request_id
    where rr.order_id = p_order_id
      and ri.order_item_id = v_item.order_item_id
      and rr.status in ('da_nhan_hang', 'da_hoan_tien');

    if v_item.quantity > v_order_item.quantity - v_returned then
      raise exception 'Số lượng đổi trả vượt quá số lượng đã mua hoặc đã trả trước đó'
        using errcode = 'P0001';
    end if;
  end loop;

  insert into public.return_requests (
    order_id,
    reason,
    description,
    status,
    photo_paths,
    created_at
  )
  values (
    p_order_id,
    p_reason,
    v_description,
    'cho_duyet',
    v_paths,
    v_now
  )
  returning id into v_request_id;

  insert into public.return_items (return_request_id, order_item_id, quantity)
  select
    v_request_id,
    (e->>'orderItemId')::uuid,
    (e->>'quantity')::integer
  from jsonb_array_elements(p_items) as e;

  return jsonb_build_object(
    'id', v_request_id,
    'order_id', p_order_id,
    'status', 'cho_duyet',
    'created_at', v_now
  );
end;
$$;

revoke all on function public.create_return_request(
  uuid, text, uuid, public.return_reason, text, text[], jsonb
) from public, anon, authenticated;
grant execute on function public.create_return_request(
  uuid, text, uuid, public.return_reason, text, text[], jsonb
) to service_role;

-- Nhân viên duyệt hoặc từ chối yêu cầu đang chờ. Từ chối bắt buộc ghi lý do.
create function public.review_return(
  p_return_id uuid,
  p_decision public.return_status,
  p_note text,
  p_staff uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_order_id uuid;
  v_request public.return_requests%rowtype;
  v_note text;
begin
  if p_return_id is null then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  if p_staff is null or not exists (
    select 1
    from public.profiles pr
    where pr.id = p_staff
      and pr.role in ('nhan_vien', 'chu_tiem')
  ) then
    raise exception 'Người thực hiện không có quyền quản trị' using errcode = '42501';
  end if;

  if p_decision is null or p_decision not in ('da_duyet', 'tu_choi') then
    raise exception 'Quyết định duyệt yêu cầu không hợp lệ' using errcode = '22023';
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Ghi chú tối đa 500 ký tự' using errcode = '22023';
  end if;
  if p_decision = 'tu_choi' and v_note is null then
    raise exception 'Cần ghi lý do từ chối yêu cầu đổi trả' using errcode = '22023';
  end if;

  select rr.order_id
  into v_order_id
  from public.return_requests rr
  where rr.id = p_return_id;

  if not found then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  -- Khóa orders trước, rồi khóa yêu cầu.
  perform 1
  from public.orders o
  where o.id = v_order_id
  for update;

  select * into v_request
  from public.return_requests rr
  where rr.id = p_return_id
  for update;

  if not found then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  if v_request.status <> 'cho_duyet' then
    raise exception 'Yêu cầu đổi trả không còn ở trạng thái chờ duyệt'
      using errcode = 'P0001';
  end if;

  update public.return_requests
  set
    status = p_decision,
    reviewed_by = p_staff,
    reviewed_at = v_now,
    review_note = v_note
  where id = p_return_id
    and status = 'cho_duyet';

  if not found then
    raise exception 'Yêu cầu đổi trả vừa được người khác xử lý' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'id', p_return_id,
    'order_id', v_order_id,
    'status', p_decision,
    'review_note', v_note,
    'reviewed_by', p_staff,
    'reviewed_at', v_now
  );
end;
$$;

revoke all on function public.review_return(
  uuid, public.return_status, text, uuid
) from public, anon, authenticated;
grant execute on function public.review_return(
  uuid, public.return_status, text, uuid
) to service_role;

-- Nhân viên nhận lại hàng đã duyệt: chọn số bán lại được và số hỏng từng món.
-- Chỉ số bán lại được cộng tồn và ghi stock_moves (reason doi_tra); hàng hỏng
-- chỉ lưu số lượng. Chỉ chạy một lần. Trả hết mọi món của đơn thì đơn chuyển
-- doi_tra và ghi order_events; trả một phần thì đơn giữ hoan_tat.
create function public.receive_return(
  p_return_id uuid,
  p_items jsonb,
  p_note text,
  p_staff uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_order_id uuid;
  v_order public.orders%rowtype;
  v_request public.return_requests%rowtype;
  v_note text;
  v_item record;
  v_return_item record;
  v_restocked integer := 0;
  v_damaged integer := 0;
  v_new_order_status public.order_status;
  v_full boolean;
begin
  if p_return_id is null then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  if p_staff is null or not exists (
    select 1
    from public.profiles pr
    where pr.id = p_staff
      and pr.role in ('nhan_vien', 'chu_tiem')
  ) then
    raise exception 'Người thực hiện không có quyền quản trị' using errcode = '42501';
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Ghi chú tối đa 500 ký tự' using errcode = '22023';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Thiếu số lượng nhận lại của các món' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as e
    where jsonb_typeof(e) <> 'object'
      or (e->>'returnItemId') is null
      or (e->>'returnItemId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or (e->>'restockQuantity') is null
      or (e->>'restockQuantity') !~ '^[0-9]{1,7}$'
      or (e->>'damagedQuantity') is null
      or (e->>'damagedQuantity') !~ '^[0-9]{1,7}$'
  ) then
    raise exception 'Số lượng nhận lại không hợp lệ' using errcode = '22023';
  end if;

  if (
    select count(*)
    from jsonb_array_elements(p_items) as e
  ) <> (
    select count(distinct e->>'returnItemId')
    from jsonb_array_elements(p_items) as e
  ) then
    raise exception 'Món nhận lại không hợp lệ' using errcode = '22023';
  end if;

  select rr.order_id
  into v_order_id
  from public.return_requests rr
  where rr.id = p_return_id;

  if not found then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  -- Khóa orders trước, rồi yêu cầu, rồi variants theo thứ tự id.
  select * into v_order
  from public.orders o
  where o.id = v_order_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  select * into v_request
  from public.return_requests rr
  where rr.id = p_return_id
  for update;

  if not found then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  if v_request.status <> 'da_duyet' then
    raise exception 'Yêu cầu đổi trả không còn ở trạng thái chờ nhận hàng'
      using errcode = 'P0001';
  end if;

  perform v.id
  from public.variants v
  where v.id in (
    select distinct oi.variant_id
    from public.return_items ri
    join public.order_items oi on oi.id = ri.order_item_id
    where ri.return_request_id = p_return_id
  )
  order by v.id
  for update;

  if (
    select count(*)
    from jsonb_array_elements(p_items) as e
  ) <> (
    select count(*)
    from public.return_items ri
    where ri.return_request_id = p_return_id
  ) then
    raise exception 'Phải nhập số lượng cho mọi món trong yêu cầu' using errcode = '22023';
  end if;

  for v_item in
    select
      (e->>'returnItemId')::uuid as return_item_id,
      (e->>'restockQuantity')::integer as restock_quantity,
      (e->>'damagedQuantity')::integer as damaged_quantity
    from jsonb_array_elements(p_items) as e
  loop
    select ri.id, ri.quantity, oi.variant_id
    into v_return_item
    from public.return_items ri
    join public.order_items oi on oi.id = ri.order_item_id
    where ri.id = v_item.return_item_id
      and ri.return_request_id = p_return_id
    for update of ri;

    if not found then
      raise exception 'Món trong yêu cầu đổi trả không hợp lệ' using errcode = 'P0001';
    end if;

    if v_item.restock_quantity + v_item.damaged_quantity <> v_return_item.quantity then
      raise exception 'Số lượng bán lại cộng hàng hỏng phải bằng số lượng trả'
        using errcode = '22023';
    end if;

    update public.return_items
    set
      restock_quantity = v_item.restock_quantity,
      damaged_quantity = v_item.damaged_quantity
    where id = v_item.return_item_id;
  end loop;

  for v_item in
    select
      ri.restock_quantity,
      ri.damaged_quantity,
      oi.variant_id
    from public.return_items ri
    join public.order_items oi on oi.id = ri.order_item_id
    where ri.return_request_id = p_return_id
    order by oi.variant_id, ri.id
  loop
    v_restocked := v_restocked + v_item.restock_quantity;
    v_damaged := v_damaged + v_item.damaged_quantity;

    if v_item.restock_quantity > 0 then
      update public.variants
      set stock = stock + v_item.restock_quantity
      where id = v_item.variant_id;

      insert into public.stock_moves (
        variant_id,
        order_id,
        quantity,
        reason,
        note,
        created_by,
        created_at
      )
      values (
        v_item.variant_id,
        v_order_id,
        v_item.restock_quantity,
        'doi_tra',
        coalesce(v_note, 'Nhận lại hàng đổi trả'),
        p_staff,
        v_now
      );
    end if;
  end loop;

  update public.return_requests
  set
    status = 'da_nhan_hang',
    received_by = p_staff,
    received_at = v_now,
    receive_note = v_note
  where id = p_return_id
    and status = 'da_duyet';

  if not found then
    raise exception 'Yêu cầu đổi trả vừa được người khác xử lý' using errcode = 'P0001';
  end if;

  -- Trả hết mọi món (cộng dồn các lần đã nhận/hoàn) thì đơn chuyển doi_tra.
  select not exists (
    select 1
    from public.order_items oi
    where oi.order_id = v_order_id
      and oi.quantity > coalesce((
        select sum(ri.quantity)
        from public.return_items ri
        join public.return_requests rr on rr.id = ri.return_request_id
        where rr.order_id = v_order_id
          and ri.order_item_id = oi.id
          and rr.status in ('da_nhan_hang', 'da_hoan_tien')
      ), 0)
  )
  into v_full;

  v_new_order_status := v_order.status;
  if v_full then
    update public.orders
    set status = 'doi_tra'
    where id = v_order_id
      and status = 'hoan_tat';

    if not found then
      raise exception 'Đơn hàng không còn ở trạng thái hoàn tất' using errcode = 'P0001';
    end if;

    insert into public.order_events (
      order_id,
      from_status,
      to_status,
      note,
      created_by,
      is_system,
      created_at
    )
    values (
      v_order_id,
      'hoan_tat',
      'doi_tra',
      'Đã nhận lại toàn bộ hàng đổi trả',
      p_staff,
      false,
      v_now
    );

    v_new_order_status := 'doi_tra';
  end if;

  return jsonb_build_object(
    'id', p_return_id,
    'order_id', v_order_id,
    'status', 'da_nhan_hang',
    'order_status', v_new_order_status,
    'restocked', v_restocked,
    'damaged', v_damaged,
    'received_by', p_staff,
    'received_at', v_now
  );
end;
$$;

revoke all on function public.receive_return(
  uuid, jsonb, text, uuid
) from public, anon, authenticated;
grant execute on function public.receive_return(
  uuid, jsonb, text, uuid
) to service_role;

-- Ghi nhận đã hoàn tiền cho yêu cầu đã nhận hàng. Chỉ ghi sổ, không tự chuyển
-- tiền, không đụng tồn kho. Số tiền không vượt giá trị món đã trả cộng phần phí
-- giao chưa hoàn ở các yêu cầu trước của cùng đơn.
create function public.mark_refunded(
  p_return_id uuid,
  p_amount integer,
  p_method public.refund_method,
  p_staff uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_order_id uuid;
  v_order public.orders%rowtype;
  v_request public.return_requests%rowtype;
  v_items_value bigint;
  v_shipping_refunded bigint;
  v_max_refund bigint;
begin
  if p_return_id is null then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  if p_staff is null or not exists (
    select 1
    from public.profiles pr
    where pr.id = p_staff
      and pr.role in ('nhan_vien', 'chu_tiem')
  ) then
    raise exception 'Người thực hiện không có quyền quản trị' using errcode = '42501';
  end if;

  if p_amount is null or p_amount < 0 then
    raise exception 'Số tiền hoàn không hợp lệ' using errcode = '22023';
  end if;

  if p_method is null then
    raise exception 'Cách hoàn tiền không hợp lệ' using errcode = '22023';
  end if;

  select rr.order_id
  into v_order_id
  from public.return_requests rr
  where rr.id = p_return_id;

  if not found then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  -- Khóa orders trước rồi yêu cầu, cùng thứ tự các hàm khác.
  select * into v_order
  from public.orders o
  where o.id = v_order_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  select * into v_request
  from public.return_requests rr
  where rr.id = p_return_id
  for update;

  if not found then
    raise exception 'Không tìm thấy yêu cầu đổi trả' using errcode = 'P0002';
  end if;

  if v_request.status <> 'da_nhan_hang' then
    raise exception 'Chỉ ghi hoàn tiền sau khi đã nhận lại hàng' using errcode = 'P0001';
  end if;

  select coalesce(sum(ri.quantity::bigint * oi.unit_price::bigint), 0)::bigint
  into v_items_value
  from public.return_items ri
  join public.order_items oi on oi.id = ri.order_item_id
  where ri.return_request_id = p_return_id;

  -- Phần hoàn vượt giá trị món ở yêu cầu trước chính là phí giao đã hoàn.
  select coalesce(sum(greatest(rr.refund_amount - (
    select sum(ri.quantity::bigint * oi.unit_price::bigint)
    from public.return_items ri
    join public.order_items oi on oi.id = ri.order_item_id
    where ri.return_request_id = rr.id
  ), 0)), 0)::bigint
  into v_shipping_refunded
  from public.return_requests rr
  where rr.order_id = v_order_id
    and rr.id <> p_return_id
    and rr.status = 'da_hoan_tien';

  v_max_refund := v_items_value
    + greatest(coalesce(v_order.shipping_fee, 0) - v_shipping_refunded, 0);

  if p_amount::bigint > v_max_refund then
    raise exception 'Số tiền hoàn vượt quá giá trị món đã trả cộng phí giao chưa hoàn'
      using errcode = 'P0001';
  end if;

  update public.return_requests
  set
    status = 'da_hoan_tien',
    refund_amount = p_amount,
    refund_method = p_method,
    refunded_by = p_staff,
    refunded_at = v_now
  where id = p_return_id
    and status = 'da_nhan_hang';

  if not found then
    raise exception 'Yêu cầu đổi trả vừa được người khác xử lý' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'id', p_return_id,
    'order_id', v_order_id,
    'status', 'da_hoan_tien',
    'refund_amount', p_amount,
    'refund_method', p_method,
    'refunded_by', p_staff,
    'refunded_at', v_now
  );
end;
$$;

revoke all on function public.mark_refunded(
  uuid, integer, public.refund_method, uuid
) from public, anon, authenticated;
grant execute on function public.mark_refunded(
  uuid, integer, public.refund_method, uuid
) to service_role;
