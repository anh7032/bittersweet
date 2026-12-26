-- Email xác nhận đơn: khách tự chọn để lại email. confirmation_sent_at được
-- đánh dấu trước khi gửi để hai lần gọi cùng lúc không gửi hai email.
alter table public.orders
  add column recipient_email text
    check (char_length(recipient_email) between 3 and 254),
  add column confirmation_sent_at timestamptz;
