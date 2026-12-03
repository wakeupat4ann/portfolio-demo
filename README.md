# Portfolio mẫu cho GitHub Pages

Mẫu HTML, CSS và JavaScript thuần. Tên Minh An, địa chỉ email và cả ba dự án là nội dung minh họa.

## Xem và sửa

- Mở `index.html` trong trình duyệt. Các điểm trên bản đồ đổi phần giới thiệu dự án. Dùng phím mũi tên khi đang chọn một điểm để chuyển qua các điểm khác.
- Sửa phần giới thiệu, liên hệ, nội dung dự án và mô tả bản đồ trong `index.html`. Tên và mô tả ngắn trên bản đồ nằm ở các thuộc tính `data-title` và `data-summary`.
- Cập nhật `cv.html`. Nút **In hoặc lưu PDF** dùng hộp thoại in của trình duyệt.
- Thay các ảnh minh họa trong `assets/`. Giữ đường dẫn tương đối `./assets/…` để trang chạy được cả ở tên miền gốc lẫn dưới thư mục của repo.

## Đăng lên GitHub Pages

1. Tạo repo `ten-ban.github.io` nếu muốn dùng địa chỉ `https://ten-ban.github.io/`. Repo thường có tên `portfolio` sẽ dùng địa chỉ `https://ten-ban.github.io/portfolio/`.
2. Đưa các tệp trong mẫu lên thư mục gốc của nhánh `main`. Giữ `index.html` và `.nojekyll` ngay ở cấp gốc.
3. Vào **Settings → Pages**, chọn **Deploy from a branch**, rồi chọn **main** và **/(root)**. Bấm **Save**. Khi xuất bản xong, mở **Visit site**.

[Hướng dẫn cấu hình nguồn xuất bản của GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
