import { ChatMessage, QuickPrompt } from '@/types/chat';

export const medicalDisclaimer =
  'Lưu ý y tế: HealthMate AI chỉ đóng vai trò hỗ trợ lối sống, dinh dưỡng và vận động lành mạnh. Thông tin không thay thế cho chẩn đoán, điều trị hoặc lời khuyên từ bác sĩ chuyên khoa.';

export const mockQuickPrompts: QuickPrompt[] = [
  {
    id: 'qp_1',
    title: 'Gợi ý bữa tối',
    subtitle: 'Dưới 500 kcal giàu đạm',
    promptText: 'Gợi ý cho tôi thực đơn bữa tối dưới 500 kcal với nguyên liệu dễ tìm ở Việt Nam, ưu tiên giàu đạm để phục hồi cơ bắp.',
    icon: 'restaurant-outline',
    category: 'nutrition',
  },
  {
    id: 'qp_2',
    title: 'Bài tập đốt mỡ 20p',
    subtitle: 'Tập tại nhà không cần dụng cụ',
    promptText: 'Hãy thiết kế buổi tập HIIT 20 phút tại nhà giúp tối ưu đốt mỡ và bảo vệ khớp gối.',
    icon: 'flame-outline',
    category: 'fitness',
  },
  {
    id: 'qp_3',
    title: 'Cải thiện giấc ngủ',
    subtitle: 'Thói quen ngủ sâu',
    promptText: 'Tôi thường bị khó ngủ và tỉnh giấc giữa đêm. Bạn có lời khuyên khoa học nào để cải thiện chất lượng giấc ngủ sâu không?',
    icon: 'moon-outline',
    category: 'sleep',
  },
  {
    id: 'qp_4',
    title: 'Phân tích chỉ số',
    subtitle: 'Đánh giá BMI & TDEE hiện tại',
    promptText: 'Hãy phân tích các chỉ số hiện tại của tôi (Chiều cao: 175cm, Cân nặng: 68.5kg, BMI: 22.4) và cho lời khuyên phù hợp.',
    icon: 'analytics-outline',
    category: 'general',
  },
];

export const mockChatMessages: ChatMessage[] = [
  {
    id: 'msg_1',
    sender: 'ai',
    text: 'Xin chào Tuấn! Tôi là HealthMate AI. Hôm nay bạn đã hoàn thành 84% mục tiêu bước chân (8,420 bước) và nạp 1,185 kcal dinh dưỡng rất cân bằng. Tôi có thể giúp gì cho mục tiêu sức khỏe của bạn lúc này?',
    timestamp: '17:15',
    category: 'general',
    disclaimer: medicalDisclaimer,
    suggestedActions: [
      'Gợi ý món ăn nhẹ trước khi tập',
      'Kiểm tra lượng nước uống',
      'Đánh giá tiến độ tuần này',
    ],
  },
  {
    id: 'msg_2',
    sender: 'user',
    text: 'Tối nay tôi định đi tập gym lúc 18:00, tôi nên ăn nhẹ món gì để có năng lượng tốt nhất mà không bị nặng bụng?',
    timestamp: '17:18',
    category: 'nutrition',
  },
  {
    id: 'msg_3',
    sender: 'ai',
    text: 'Với buổi tập gym lúc 18:00 (còn khoảng 40 phút nữa), bạn nên ưu tiên nguồn tinh bột hấp thu nhanh kết hợp ít protein dễ tiêu hóa, tránh nhiều chất béo hoặc chất xơ:\n\n1. Chuối chín (1 quả) + 1 thìa cà phê bơ đậu phộng (~130 kcal).\n2. Hoặc 1 lát bánh mì hoa cúc/bánh mì đen quết ít mật ong.\n3. Uống thêm 200 - 300ml nước lọc ngay bây giờ để cơ bắp đủ nước.\n\nSau buổi tập lúc 19:30, bạn có thể thưởng thức món Cá hồi áp chảo + salad như đã lên lịch nhé!',
    timestamp: '17:19',
    category: 'nutrition',
    suggestedActions: ['Ghi nhận bữa ăn nhẹ', 'Kế hoạch uống nước'],
  },
];

