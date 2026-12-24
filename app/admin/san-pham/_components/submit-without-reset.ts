import { startTransition, type FormEvent } from "react";

/**
 * React tự reset form sau mỗi lần chạy action, làm ô chọn và ô đánh dấu lệch
 * khỏi state (bấm lưu lần nữa sẽ gửi sai trạng thái). Tự gửi thì form giữ nguyên.
 */
export function submitWithoutReset(formAction: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { submitter } = event.nativeEvent as SubmitEvent;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => formAction(formData));
  };
}
