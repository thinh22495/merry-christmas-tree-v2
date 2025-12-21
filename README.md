# 🎄 Interactive Christmas Tree - Cây Thông Noel Tương Tác

Một ứng dụng 3D tương tác với cây thông Noel, sử dụng công nghệ nhận diện cử chỉ bàn tay qua webcam và hiển thị album ảnh kỷ niệm theo phong cách Polaroid sang trọng.
![alt text](thumbnail.png)

## ✨ Tính Năng Chính

### 🎅 Hai Chế Độ Hiển Thị
- **Chế độ Cây Thông (FORMED)**: Cây thông Noel 3D đẹp mắt với hiệu ứng ánh sáng lung linh
- **Chế độ Hộp Quà (CHAOS)**: Các hộp quà bay lơ lửng với hiệu ứng hạt particle độc đáo

### 👋 Điều Khiển Bằng Cử Chỉ Bàn Tay
Sử dụng MediaPipe Hand Tracking để nhận diện và điều khiển:
- **Di chuyển bàn tay**: Điều khiển vị trí camera/view trong không gian 3D
- **Mở bàn tay / Nắm tay lại**: Chuyển đổi giữa chế độ cây thông và hộp quà
- **Hai bàn tay cùng lúc**: Hiển thị ảnh kỷ niệm gần nhất với khung Polaroid sang trọng

### 📸 Album Ảnh Kỷ Niệm
- Tự động tải ảnh từ thư mục `/public/photos`
- Hiển thị ảnh theo phong cách khung Polaroid với hiệu ứng vàng gold
- Di chuyển một tay để xem ảnh tiếp theo khi đang ở chế độ xem ảnh
- Hỗ trợ nhiều ảnh (hiện tại đang default 22 ảnh)

### 🎨 Giao Diện Cao Cấp
- Theme màu vàng gold (#D4AF37) sang trọng
- Typography font serif Cinzel cổ điển
- Hiệu ứng blur, shadow và animation mượt mà
- Responsive design phù hợp mọi kích thước màn hình
- Được bổ sung thêm hiệu ứng đèn, tuyết rơi,...
- Chế độ pháo hoa
- Chế độ hộp quà
- Chế độ lá thư

## 🛠️ Công Nghệ Sử Dụng

### Frontend Framework
- **React 19.2** - UI framework
- **TypeScript 5.8** - Type-safe development
- **Vite 6.2** - Build tool và dev server

### 3D Graphics
- **Three.js 0.181** - WebGL 3D library
- **@react-three/fiber** - React renderer cho Three.js
- **@react-three/drei** - Helper utilities cho R3F
- **@react-three/postprocessing** - Post-processing effects

### AI & Computer Vision
- **@mediapipe/tasks-vision 0.10.3** - Hand gesture recognition
- Webcam integration cho real-time tracking

### Utilities
- **nanoid** - Unique ID generation
- **AWS SDK S3** - Cloud storage integration (optional)

## 📁 Cấu Trúc Dự Án

```
christmas-tree/
├── components/
│   ├── Experience.tsx      # Main 3D scene component
│   ├── Foliage.tsx        # Christmas tree foliage
│   ├── TreeStar.tsx       # Star decoration on top
│   ├── Polaroids.tsx      # Photo frames (Polaroid style)
│   ├── GestureController.tsx  # Hand gesture detection
│   └── UIOverlay.tsx      # UI overlay & instructions
├── api/
│   ├── upload.ts          # Photo upload API
│   ├── share.ts           # Share functionality
│   └── ...
├── public/
│   └── photos/            # Photo album directory
│       ├── photo1.jpg
│       ├── photo2.jpg
│       └── ...
├── App.tsx                # Root application component
├── types.ts               # TypeScript type definitions
└── vite.config.ts         # Vite configuration

```

## 🚀 Cài Đặt và Chạy

### Yêu Cầu Hệ Thống
- Node.js 16.x hoặc cao hơn
- npm hoặc yarn
- Webcam cho tính năng nhận diện cử chỉ

### Cài Đặt Dependencies

```bash
npm install
```

Lệnh này sẽ tự động:
1. Cài đặt tất cả dependencies
2. Tải về model MediaPipe cho hand tracking (thông qua postinstall hook)

### Chạy Development Server

```bash
npm run dev
```

Ứng dụng sẽ chạy tại [http://localhost:3010](http://localhost:3010)

### Build Production

```bash
npm run build
```

Build output sẽ được tạo trong thư mục `dist/`

### Preview Production Build

```bash
npm run preview
```

### Chạy với Vercel Dev Server

```bash
npm run dev:vercel
```

## 📸 Thêm Ảnh Vào Album

1. Đặt ảnh của bạn vào thư mục `public/photos/`
2. Đặt tên file theo format: `photo1.jpg`, `photo2.jpg`, `photo3.jpg`, ...
3. Hỗ trợ các định dạng: `.jpg`, `.jpeg`, `.png`, `.JPG`, `.JPEG`, `.PNG`
4. Ứng dụng sẽ tự động tải 22 ảnh khi khởi động (layout đang thiết kế 22 ảnh, có thể tăng số lượng ảnh, bạn cần điều chỉnh lại layout)

**Lưu ý**: Ảnh sẽ được hiển thị theo tỷ lệ vuông (aspect-ratio: 1:1) để phù hợp với khung Polaroid.

## 🎮 Hướng Dẫn Sử Dụng

### Khởi Động
1. Mở ứng dụng và cho phép truy cập webcam
2. Đảm bảo bàn tay của bạn được chiếu sáng tốt
3. Giữ khoảng cách 40-60cm từ webcam

### Điều Khiển Cơ Bản

**Di chuyển view:**
- Đưa một bàn tay vào trước webcam
- Di chuyển bàn tay lên/xuống/trái/phải để điều khiển góc nhìn

**Chuyển chế độ:**
- **Mở bàn tay** (fingers extended) → Chế độ Cây Thông
- **Nắm tay lại** (closed fist) → Chế độ Hộp Quà

**Xem ảnh kỷ niệm:**
1. Ở chế độ Hộp Quà, đưa **cả hai bàn tay** vào webcam
2. Ảnh gần nhất sẽ hiển thị với khung Polaroid
3. Di chuyển một tay sang trái/phải để xem ảnh tiếp theo

## 🎨 Tùy Chỉnh

### Thay Đổi Màu Theme

Tìm và thay đổi màu vàng gold trong các file:
- `#D4AF37` - Màu gold chính
- `#F5E6BF` - Màu gold nhạt
- `#C5A028` - Màu gold đậm

### Thay Đổi Thông Điệp

Chỉnh sửa tiêu đề trong [components/UIOverlay.tsx](components/UIOverlay.tsx#L21):

```tsx
Frohe Weihnachten, Kieu Tra!
```

### Điều Chỉnh Số Lượng Ảnh

Trong [App.tsx](App.tsx#L65), thay đổi:

```tsx
const maxPhotos = 22; // Số ảnh tối đa
```

## 🎯 Performance Optimization

Ứng dụng đã được tối ưu cho performance:
- Anti-aliasing: Tắt để tăng FPS
- DPR: Giới hạn ở [1, 2] để cân bằng chất lượng/hiệu năng
- Error boundary: Xử lý lỗi gracefully khi tải 3D resources
- Suspense: Lazy loading components

## 🐛 Xử Lý Lỗi

### Webcam không hoạt động
- Kiểm tra quyền truy cập camera trong browser
- Thử refresh trang
- Kiểm tra không có ứng dụng khác đang sử dụng webcam

### Ảnh không hiển thị
- Kiểm tra ảnh đã được đặt đúng trong `public/photos/`
- Kiểm tra tên file đúng format: `photo1.jpg`, `photo2.jpg`, etc.
- Xem console log để biết số ảnh đã tải

### Performance thấp
- Giảm số lượng ảnh
- Giảm kích thước file ảnh (optimize trước khi upload)
- Thử tắt một số post-processing effects

## 📝 Scripts Khác

```bash
# Tải model MediaPipe thủ công
npm run download-model
```

## 🌟 Credits

- **3D Graphics**: Three.js & React Three Fiber
- **Hand Tracking**: Google MediaPipe
- **Design**: Luxury gold theme inspired by traditional Christmas aesthetics
- **Font**: Cinzel (Google Fonts)

## 📄 License
Private project - All rights reserved 
---

**Merry Christmas! 🎄✨**

Được tạo với ❤️ bằng React, Three.js và MediaPipe <br>
Được tham khảo từ resource: https://github.com/blackboxo/christmas-tree
