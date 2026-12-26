const PHOTO_MAX_SIDE = 1600;

/** Ảnh điện thoại thường 3 tới 8 MB, thu nhỏ ngay trên máy người gửi để vừa giới hạn gửi. */
export async function shrinkPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPEG không có nền trong suốt, không tô trắng thì ảnh PNG bị nền đen.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    return blob && blob.size < file.size
      ? new File([blob], file.name, { type: blob.type })
      : file;
  } catch {
    // Không đọc được thì gửi nguyên file, server kiểm và báo lỗi loại file.
    return file;
  }
}
