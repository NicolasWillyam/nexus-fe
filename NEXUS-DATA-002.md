# NEXUS-DATA-002 – Price Matrix Preview (Real-time & Dynamic Data Support)

## 1. Thông tin

**Họ tên:** Nguyễn Duy Nam

**Nhóm:** 1 - Data Backend

**Task:** SV02 – Price Matrix Preview

**Ngày thực hiện:** 25/09/2026 (Cập nhật Real-time & Dynamic Symbols: 18/11/2026)

---

# 2. Chức năng này dùng để làm gì?

Chức năng Price Matrix Preview cho phép người dùng xem trước dữ liệu giá cổ phiếu trên hệ thống Nexus theo **thời gian thực (Real-time)** với các tính năng nâng cao:

1. **Hiển thị ngày tháng mới nhất lên trên đầu (Latest Dates First):** Sắp xếp dữ liệu theo ngày giảm dần (`desc`), giúp người dùng luôn quan sát được dữ liệu giá tại mốc ngày hiện tại / mới nhất ngay khi pipeline thêm hoặc cập nhật dữ liệu.
2. **Tự động thích ứng với số lượng mã cổ phiếu động (Dynamic Columns):** Bảng không fix cứng số lượng cổ phiếu; khi backend thêm 10, 50 hay 100+ mã cổ phiếu mới, hệ thống tự động trích xuất và hiển thị đầy đủ các cột tương ứng.
3. **Thẻ tóm tắt nhanh giá thị trường (Quick Quote Card - Toàn bộ 100 mã):** Cho phép tìm kiếm bất kỳ mã nào trong toàn bộ 100 mã của hệ thống. Đối với các mã chưa đồng bộ đủ lịch sử 252 ngày (44 mã), giao diện hiển thị thẻ tóm tắt giá phiên hiện tại kèm % biến động và tên công ty, không để trống màn hình.
4. **Cố định cột Date (Sticky Date Column):** Cho phép người dùng cuộn ngang thoải mái để xem hàng chục đến hàng trăm mã cổ phiếu mà vẫn luôn nhìn thấy ngày giao dịch tương ứng ở cạnh trái.
5. **Cơ chế Polling tự động làm mới ngầm (Silent Polling):** Tự động fetch dữ liệu mới sau mỗi chu kỳ mà không giật lag màn hình.
6. **Hiệu ứng biến động giá (Visual Feedback - Fix BUG2-46):** Nhận diện và đổi màu giá xanh lá khi tăng, đỏ khi giảm ngoài chu trình render, tương thích hoàn toàn React 19 StrictMode. Sử dụng khóa so sánh `${row.date}-${symbol}` đồng nhất ở cả 3 nơi (`loadData`, `initData`, `renderPriceCell`), khắc phục triệt để lỗi lệch index giữa mảng API và mảng displayData sau sắp xếp.
7. **Accessibility & Form Controls (Fix BUG2-47):** Đầy đủ thuộc tính `id` và `name` cho toàn bộ input, select controls, 0 cảnh báo ESLint / Edge DevTools.

---

# 3. Nghiệp vụ

## 3.1 Người dùng muốn làm gì?

- Người dùng muốn xem dữ liệu giá mới nhất của ngày hôm nay/ngày gần nhất ngay tại dòng đầu tiên của bảng.
- Khi pipeline cập nhật thêm các mã cổ phiếu mới (ví dụ 100 mã), người dùng muốn bảng tự động mở rộng và hiển thị đầy đủ các mã đó mà không cần sửa code frontend.
- Người dùng có thể tìm kiếm nhanh mã cổ phiếu muốn xem trong danh sách hàng trăm mã.
- Người dùng có thể đảo chiều thứ tự ngày (Mới nhất trước / Cũ nhất trước) hoặc chọn số lượng dòng preview (15, 30, 50, 100 dòng).
- Người dùng có thể tạm dừng hoặc làm mới thủ công dữ liệu bất cứ lúc nào.

## 3.2 Tại sao Nexus cần chức năng này?

- Trong hệ thống tài chính chứng khoán, dữ liệu ở thời điểm gần nhất (ngày hôm nay / phiên giao dịch mới nhất) là dữ liệu quan trọng nhất. Nếu chỉ hiển thị 15 dòng đầu tiên từ quá khứ, người dùng sẽ không thấy được giá hiện tại.
- Danh mục cổ phiếu theo dõi của quỹ hoặc hệ thống luôn thay đổi và mở rộng (có thể lên đến hàng trăm mã); giao diện phải linh hoạt tự động co giãn theo API response.

## 3.3 Người dùng sử dụng như thế nào?

1. Truy cập mục **Preview** trên sidebar (URL: `/preview`).
2. Bảng hiển thị ngay 15 dòng dữ liệu giá của các **ngày mới nhất** (có nhãn "Mới nhất" ở dòng đầu tiên).
3. Dữ liệu tự động cập nhật ngầm theo chu kỳ (mặc định 5s, kèm huy hiệu LIVE nhấp nháy).
4. Khi cuộn ngang để xem nhiều mã cổ phiếu, cột `Date` luôn được ghim cố định ở bên trái.
5. Người dùng có thể nhập mã cổ phiếu vào ô tìm kiếm để lọc nhanh các cột mong muốn.
6. Người dùng có thể bấm nút **Mới nhất trước / Cũ nhất trước** để đổi chiều sắp xếp ngày tháng.

---

# 4. API sử dụng

**API Endpoint:**

```http
GET /api/v1/data-pipeline/cleaned-price-matrix
```

**Cấu trúc dữ liệu API trả về:**
```json
{
  "status": "success",
  "trading_days_count": 252,
  "symbols": ["AAPL", "AMZN", "GOOGL", "MSFT", "NVDA", ...],
  "data": [
    { "date": "2025-08-14", "AAPL": 232.78, ... },
    ...
    { "date": "2026-08-14", "AAPL": 305.93, ... }
  ]
}
```

---

# 5. Input

- **Dữ liệu từ API:** Mảng `data` chứa các bản ghi theo ngày và mảng `symbols` (hoặc trích xuất động từ keys của record).
- **Tương tác người dùng:**
  - Sắp xếp ngày: `sortOrder` ("desc" | "asc").
  - Giới hạn dòng: `rowLimit` (15, 30, 50, 100 dòng).
  - Tìm kiếm mã: `symbolSearch` (string).
  - Điều khiển Real-time: Bật/tắt `autoRefresh`, chọn `intervalSec` (3s, 5s, 10s, 30s), nút Làm mới.

---

# 6. Output

- **Thanh trạng thái & điều khiển:**
  - Huy hiệu LIVE / PAUSED và badge số lượng mã cổ phiếu đang theo dõi.
  - Ô tìm kiếm mã cổ phiếu tức thì (`Filtered / Total symbols`).
  - Nút đảo chiều ngày, chọn số dòng và nút làm mới.
- **Bảng ma trận giá thông minh:**
  - Cột `Date` cố định (`sticky left-0`) kèm badge "Mới nhất" ở dòng đầu tiên.
  - Danh sách cột mã cổ phiếu hiển thị động theo đúng dữ liệu backend.
  - Hiệu ứng đổi màu giá xanh/đỏ khi có biến động.

---

# 7. Cách tôi thực hiện

## Bước 1 – Trích xuất động danh sách Symbols (Hỗ trợ 100+ mã)

Thay vì khai báo cố định các cột mã cổ phiếu, component trích xuất danh sách cột trực tiếp từ API:
```tsx
let extractedSymbols: string[] = [];
if (Array.isArray(result?.symbols) && result.symbols.length > 0) {
  extractedSymbols = result.symbols;
} else if (rows.length > 0) {
  const symbolSet = new Set<string>();
  rows.forEach((r) => {
    Object.keys(r).forEach((k) => {
      if (k !== "date" && k !== "id" && k !== "_id") symbolSet.add(k);
    });
  });
  extractedSymbols = Array.from(symbolSet);
}
```

## Bước 2 – Sắp xếp ngày tháng mới nhất lên đầu bảng

Để bảng luôn hiển thị dữ liệu mới nhất khi backend thêm dữ liệu ngày hiện tại:
```tsx
const displayData = useMemo(() => {
  if (!rawData.length) return [];
  const sorted = [...rawData].sort((a, b) => {
    const dateA = new Date(a.date).getTime();
    const dateB = new Date(b.date).getTime();
    return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
  });
  return sorted.slice(0, rowLimit);
}, [rawData, sortOrder, rowLimit]);
```

## Bước 3 – Thiết kế Sticky Column cho cột Date

Khi có 50 đến 100 mã cổ phiếu, bảng sẽ tràn chiều ngang. Bổ sung CSS `sticky left-0 bg-background z-10 border-r` cho cột `Date` giúp người dùng cuộn ngang thoải mái mà không bị mất dấu ngày tương ứng.

## Bước 4 – Cơ chế Polling thời gian thực

Sử dụng `setInterval` trong `useEffect` với cờ `isSilent = true` để làm mới dữ liệu ngầm mà không làm giật màn hình.

---

# 8. Code chính

- `components/PriceMatrixPreview.tsx`: Toàn bộ logic dynamic symbols, date sorting, sticky header & column, real-time polling và search filter.
- `app/preview/page.tsx`: Giao diện bao bọc Sidebar và Header chuẩn.

---

# 9. Test

| STT | Test case | Expected | Actual | Result |
|:---|:---|:---|:---|:---|
| 1 | Truy cập `/preview` | Ngày mới nhất hiển thị ở dòng đầu tiên (có badge "Mới nhất") | Ngày mới nhất hiển thị ở dòng 1 | PASS |
| 2 | Backend thêm 100 mã mới | Bảng tự động render đủ 100 cột mã cổ phiếu | Tự động thích ứng không lỗi | PASS |
| 3 | Cuộn ngang khi có nhiều mã | Cột `Date` cố định ở cạnh trái, dữ liệu giá cuộn mượt mà | Cột Date đứng yên chuẩn xác | PASS |
| 4 | Tìm kiếm mã cổ phiếu | Nhập "NVDA" hoặc "AAPL", bảng chỉ lọc hiển thị các cột phù hợp | Lọc cột chính xác | PASS |
| 5 | Đổi thứ tự sắp xếp ngày | Bấm "Mới nhất trước" ➔ chuyển sang "Cũ nhất trước" | Dữ liệu đảo chiều chuẩn xác | PASS |
| 6 | Chọn số dòng (15, 30, 50) | Bảng mở rộng số dòng hiển thị theo lựa chọn | Số dòng thay đổi đúng | PASS |
| 7 | Tự động làm mới thời gian thực | Sau chu kỳ (5s), dữ liệu fetch ngầm, timestamp cập nhật | Cập nhật êm ái, không giật trang | PASS |
| 8 | Hiệu ứng đổi màu giá (BUG2-46) | Khi giá thay đổi sau 5s, ô giá đổi màu xanh lá khi tăng, đỏ khi giảm (hoạt động tốt cả trong React StrictMode) | Ô giá đổi màu xanh/đỏ chuẩn xác | PASS |
| 9 | Kiểm tra Lint & Accessibility (BUG2-47) | Chạy `npm run lint` đạt 0 lỗi, các ô input và select có đầy đủ thuộc tính id, name | Đạt chuẩn Lint & Accessibility | PASS |

---

# 10. Screenshot

*(Đính kèm ảnh chụp màn hình giao diện Price Matrix Preview với ngày mới nhất và thanh điều khiển đa năng)*

---

# 11. Khó khăn gặp phải

1. **Hiển thị ngày cũ thay vì ngày mới:** Ban đầu code sử dụng `result.slice(0, 15)` vô tình lấy 15 ngày xa nhất trong quá khứ ở đầu mảng. Giải pháp là sắp xếp lại mảng theo `Date` giảm dần trước khi cắt dòng.
2. **Giao diện vỡ khi có nhiều mã cổ phiếu:** Khi số lượng mã tăng lên hàng chục hoặc hàng trăm, bảng bị tràn. Giải pháp là bọc container `overflow-x-auto`, thiết lập min-width cho các ô và ghim cố định cột `Date` với `sticky left-0`.
3. **Mất màu xanh/đỏ khi render trong React StrictMode (BUG2-46):** Việc đọc và ghi `prevDataRef` trong lúc render hàm `renderPriceCell` khiến lần render thứ 2 của StrictMode xóa mất màu. Giải pháp là chuyển việc so sánh giá vào hàm `loadData` và lưu biến động vào State riêng `priceChanges`.
4. **Cảnh báo Lint và thiếu id/name (BUG2-47):** Loại bỏ kiểu `any`, bổ sung `id` và `name` cho toàn bộ các input/select theo chuẩn Web Accessibility.

---

# 12. Tôi đã học được gì?

- Kỹ thuật xây dựng bảng dữ liệu động (Dynamic Data Table) có khả năng tự thích ứng với số lượng cột thay đổi từ API.
- Cách xử lý hiển thị chuỗi thời gian (Time-series data) ưu tiên dữ liệu mới nhất.
- Hiểu sâu về cơ chế StrictMode trong React 19 và lý do tại sao không bao giờ được đọc/ghi `ref` trong thân hàm render.
- Nâng cao tính trợ năng (Accessibility - a11y) với đầy đủ `id`, `name`, `label` cho các điều khiển form.

---

# 13. Git

**Branch:**  
`feature/NEXUS-DATA-002-price-matrix-preview`

**Commit:**  
`fix: resolve BUG2-46 price color highlight and BUG2-47 lint accessibility warnings`

**Pull Request:**  
`[NEXUS-DATA-002] Implement dynamic real-time Price Matrix Preview with latest dates`
