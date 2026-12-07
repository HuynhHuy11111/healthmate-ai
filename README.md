# HealthMate AI

Ứng dụng theo dõi sức khỏe gồm Expo/React Native, API Node.js/Express, MongoDB và chatbot chạy cục bộ bằng Ollama `qwen3.5:2b`. Repository có bộ seed giả lập; không kèm dữ liệu sức khỏe hoặc thông tin đăng nhập thật.

## 1. Phần mềm cần có

- Git.
- Node.js `^22.13.0` hoặc `^24.3.0` và npm (theo trường `engines` của Expo 58.1.1; bản chuẩn bị này đã kiểm tra bằng Node 24.21.0).
- MongoDB local hoặc MongoDB Atlas của riêng bạn.
- Ollama cài trên chính máy chạy Backend.
- Android Studio Emulator, LDPlayer hoặc thiết bị Android. Expo Go chỉ phù hợp khi các native module của SDK hiện tại được Expo Go hỗ trợ; nếu không, dùng development build.

Kiểm tra nhanh trên PowerShell:

```powershell
Set-Location .\healthmate-ai
.\scripts\check-environment.ps1
```

## 2. Clone repository

```powershell
git clone <URL_REPOSITORY_CUA_BAN>
Set-Location .\healthmate-ai
```

## 3. Cài dependencies đúng lockfile

```powershell
npm.cmd ci
Set-Location .\backend
npm.cmd ci
Set-Location ..
```

Hoặc chạy `./scripts/setup.ps1`. Script chỉ gọi `npm ci`; không cài phần mềm hệ thống, không sửa `.env` và không chạy seed.

## 4. Cấu hình môi trường

Tạo hai tệp cấu hình riêng cho từng máy:

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
```

Frontend cần `EXPO_PUBLIC_API_URL`. Backend cần tối thiểu `MONGODB_URI`, `MONGODB_DATABASE_NAME=healthmate`, `PORT`, `JWT_SECRET`, `JWT_EXPIRES_IN`; HealthAI dùng `CHAT_AI_PROVIDER`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, timeout, giới hạn output và số tin nhắn ngữ cảnh.

Tạo JWT secret riêng:

```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[Convert]::ToBase64String($bytes)
```

Dán kết quả vào `backend/.env` trên máy của bạn. Không commit `.env`; không dùng URI/secret của tác giả.

## 5. MongoDB và dữ liệu demo

Backend và seed cùng dùng `MONGODB_DATABASE_NAME`; nếu không đặt, giá trị mặc định là `healthmate`. Seed chỉ chạy khi `MONGODB_DATABASE_NAME` và `DEMO_DATABASE_CONFIRM` đều chính xác là `healthmate`, đồng thời mật khẩu được truyền lúc chạy. Ví dụ trong `backend/.env`:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DATABASE_NAME=healthmate
DEMO_DATABASE_CONFIRM=healthmate
DEMO_USER_EMAIL=demo@healthmate.local
```

Seed không xóa dữ liệu và chỉ chèn bộ demo có ID cố định nếu chưa tồn tại. Chạy lại không tạo trùng; xung đột tài khoản làm script dừng. Dữ liệu “hôm nay” dùng `Asia/Ho_Chi_Minh`, sleep thuộc ngày thức dậy, meal có trạng thái completed và DailyStepLog là số bước tích lũy.

Chạy seed mà không ghi mật khẩu vào tệp:

```powershell
Set-Location .\backend
$secure = Read-Host 'Nhap mat khau demo (toi thieu 12 ky tu)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:DEMO_USER_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  npm.cmd run seed:demo
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  Remove-Item Env:DEMO_USER_PASSWORD -ErrorAction SilentlyContinue
}
Set-Location ..
```

Đăng nhập bằng `DEMO_USER_EMAIL` và mật khẩu vừa nhập. Seed tạo User, HealthProfile, meal/items, WaterLog, ActivityRecord, DailyStepLog, SleepRecord và ChatConsent; nội dung hoàn toàn tổng hợp.

Với Atlas, hãy dùng database `healthmate` và database user, rồi thêm IP máy bạn vào Network Access. Nếu nhiều người cùng dùng một Atlas, chia sẻ riêng cùng connection string và giữ `MONGODB_DATABASE_NAME=healthmate`; tuyệt đối không đưa URI có credentials lên Git. Mỗi người đăng ký một tài khoản HealthMate AI riêng để dữ liệu được tách theo tài khoản.

## 6. Ollama cục bộ

```powershell
ollama pull qwen3.5:2b
ollama list
```

Ollama phải phục vụ tại `http://127.0.0.1:11434`. Trong `backend/.env`:

```dotenv
CHAT_AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3.5:2b
OLLAMA_TIMEOUT_MS=60000
OLLAMA_MAX_OUTPUT_TOKENS=500
CHAT_CONTEXT_MAX_MESSAGES=10
```

Ứng dụng cố ý chỉ chấp nhận Ollama loopback HTTP, không dùng Ollama Cloud hoặc API AI trả phí.

## 7. Chạy Backend

Mở PowerShell thứ nhất:

```powershell
Set-Location .\healthmate-ai\backend
npm.cmd run dev
```

Backend lắng nghe `0.0.0.0:5000` theo cấu hình để emulator truy cập. Chạy bản build:

```powershell
npm.cmd run build
npm.cmd start
```

## 8. Chạy Frontend trên Android

Chọn `EXPO_PUBLIC_API_URL` theo môi trường:

- Android Studio Emulator: `http://10.0.2.2:5000/api`.
- LDPlayer: thử `http://10.0.2.2:5000/api`; nếu không được, dùng IPv4 LAN của máy chạy Backend, ví dụ `http://192.168.x.y:5000/api`.
- Thiết bị thật: dùng IPv4 LAN; điện thoại và máy tính phải cùng mạng.

Không dùng `localhost`/`127.0.0.1` trong Frontend Android vì đó là chính emulator/điện thoại. Cho phép Node/port 5000 qua Windows Firewall trên mạng Private nếu cần.

Mở PowerShell thứ hai:

```powershell
Set-Location .\healthmate-ai
npm.cmd start
```

Nhấn `a` hoặc chạy `npm.cmd run android`. Sau khi đổi `.env`, dừng Metro rồi khởi động lại. Nếu native module không có trong Expo Go, tạo development build theo tài liệu Expo SDK 58.

## 9. Kiểm thử

1. Đăng ký tài khoản mới, đăng xuất và đăng nhập lại.
2. Hoàn thành HealthProfile/onboarding.
3. Nutrition: thêm meal completed, món ăn và nước; kiểm tra tổng ngày.
4. Activity: thêm hoạt động, cập nhật bước tích lũy.
5. Sleep: nhập giờ ngủ/thức; kiểm tra bản ghi thuộc ngày thức dậy.
6. Chat: xác nhận consent, tạo hội thoại và hỏi về dữ liệu demo.
7. HealthAI: xác nhận Ollama/model và kiểm tra lịch sử chat.

Kiểm tra tự động:

```powershell
# Root
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npx expo-doctor

# Backend
Set-Location .\backend
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

Các test hiện có không ghi MongoDB thật. Không chạy seed vào database không phải demo.

## 10. Xử lý sự cố

- **Missing script: dev:** script nằm trong `backend/package.json`; vào thư mục `backend` rồi chạy.
- **MongoDB connection failed:** kiểm tra URI, dịch vụ, DNS/TLS và quyền. Backend cố ý không in URI.
- **Atlas từ chối kết nối:** thêm IP hiện tại vào Network Access và kiểm tra database user; không mở `0.0.0.0/0` lâu dài.
- **JWT configuration is missing:** đặt cả `JWT_SECRET` và `JWT_EXPIRES_IN`, rồi restart Backend.
- **LDPlayer không gọi API:** kiểm tra URL LAN/`10.0.2.2`, port 5000, firewall và Backend bind `0.0.0.0`.
- **Ollama port 11434 in use:** giữ một tiến trình; dùng `Get-NetTCPConnection -LocalPort 11434` để kiểm tra.
- **Ollama model not found:** chạy `ollama pull qwen3.5:2b` và giữ đúng tên trong `.env`.
- **HTTP 503/504:** kiểm tra Ollama/model; với timeout có thể tăng giới hạn hợp lý hoặc giảm tải/output.
- **Metro cache:** dừng Metro rồi chạy `npx expo start --clear`.
- **Thiếu RAM:** đóng ứng dụng nặng, giảm RAM/CPU LDPlayer và giới hạn output; model vẫn là `qwen3.5:2b`.
- **`.env` không được nhận:** kiểm tra vị trí (root cho Expo, `backend/` cho API), đúng tên biến và restart. Biến Expo phải có tiền tố `EXPO_PUBLIC_`.

## Giới hạn

- Statistics chưa thuộc phạm vi release.
- HealthAI không thay thế tư vấn/chẩn đoán y khoa.
- Ollama chạy trên máy Backend; emulator không gọi trực tiếp cổng 11434.
- Repository không phân phối MongoDB, Ollama model blobs, APK hoặc credentials.
