import { ChatMessage } from '@/types/chat';
import { medicalDisclaimer } from '@/data/mockChat';

export const generateAiHealthResponse = async (userPrompt: string): Promise<ChatMessage> => {
  // Giả lập độ trễ phản hồi tự nhiên của AI (300ms)
  await new Promise((resolve) => setTimeout(resolve, 350));

  const lower = userPrompt.toLowerCase();
  const now = new Date();
  const timeString = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  let replyText = '';
  let category: ChatMessage['category'] = 'general';
  let suggestedActions: string[] = [];

  if (lower.includes('bữa tối') || lower.includes('ăn gì') || lower.includes('thực đơn') || lower.includes('dinh dưỡng')) {
    category = 'nutrition';
    replyText =
      'Dựa trên mục tiêu giảm mỡ và lượng calo còn lại hôm nay (665 kcal), tôi đề xuất thực đơn bữa tối cân bằng sau:\n\n' +
      '🥗 Món chính: 160g ức gà hoặc phi lê cá hồi hấp sả chanh (~250 kcal, 32g Protein).\n' +
      '🥔 Tinh bột chậm: 1/2 củ khoai lang vàng luộc (~80 kcal, 18g Carbs).\n' +
      '🥦 Rau xanh: 1 đĩa bông cải, đậu que hấp dầu ô liu nhẹ (~90 kcal, giàu xơ).\n\n' +
      'Tổng năng lượng: ~420 kcal. Bạn nhớ ăn trước 20:00 để hệ tiêu hóa nghỉ ngơi tốt trước khi ngủ nhé!';
    suggestedActions = ['Thêm món này vào thực đơn', 'Gợi ý món chay', 'Xem chi tiết Macro'];
  } else if (lower.includes('tập') || lower.includes('chạy bộ') || lower.includes('gym') || lower.includes('bài tập')) {
    category = 'fitness';
    replyText =
      'Hôm nay bạn đã hoàn thành 8,420 / 10,000 bước chân. Để đạt mục tiêu 10,000 bước và kích hoạt đốt mỡ hiệu quả:\n\n' +
      '🔥 Buổi tập nhanh 20 phút:\n' +
      '1. Khởi động khớp xoay toàn thân: 3 phút.\n' +
      '2. Bodyweight Squats: 3 hiệp x 15 lần (nghỉ 45s).\n' +
      '3. Đi bộ nhanh hoặc leo cầu thang: 10 phút.\n' +
      '4. Plank: 3 hiệp x 30-45 giây.\n' +
      '5. Giãn cơ hồi phục: 3 phút.\n\n' +
      'Ước tính tiêu hao thêm: ~140 kcal, giúp bạn chạm mốc 10,000 bước!';
    suggestedActions = ['Bắt đầu bấm giờ', 'Bài tập nhẹ hơn', 'Đánh giá nhịp tim'];
  } else if (lower.includes('nước') || lower.includes('uống')) {
    category = 'wellness';
    replyText =
      'Hôm nay bạn đã uống 1,850 ml / 2,500 ml mục tiêu (đạt 74%).\n\n' +
      '💧 Mẹo tối ưu hấp thu nước:\n' +
      '• Uống từng ngụm nhỏ 150 - 200ml, không uống ực một lượng lớn cùng lúc.\n' +
      '• Sau 20:00, hạn chế uống nhiều để tránh thức giấc tiểu đêm làm gián đoạn giấc ngủ sâu.\n' +
      'Bạn có muốn ghi nhận ngay 1 ly 250ml nước vừa uống không?';
    suggestedActions = ['+250ml nước', '+500ml nước', 'Đặt nhắc nhở'];
  } else if (lower.includes('ngủ') || lower.includes('mệt') || lower.includes('stress')) {
    category = 'sleep';
    replyText =
      'Giấc ngủ là chìa khóa để cơ bắp phục hồi và cân bằng hormone leptin (hormone kiểm soát cảm giác đói):\n\n' +
      '🌙 Gợi ý chuẩn bị giấc ngủ chuẩn khoa học:\n' +
      '1. Tắt màn hình điện thoại hoặc bật chế độ lọc ánh sáng xanh trước khi ngủ 45 phút.\n' +
      '2. Nhiệt độ phòng lý tưởng: 24 - 26°C, thông thoáng.\n' +
      '3. Thực hành thở 4-7-8 hoặc nghe âm thanh thiên nhiên thư giãn 5 phút.';
    suggestedActions = ['Bật nhắc nhở đi ngủ', 'Phân tích giấc ngủ tuần qua'];
  } else {
    replyText =
      `Tôi đã nhận được câu hỏi của bạn: "${userPrompt}". Với vai trò HealthMate AI, tôi luôn theo dõi các chỉ số calo, vận động và giấc ngủ để đồng hành cùng bạn mỗi ngày một khỏe mạnh hơn. Bạn muốn tôi tư vấn cụ thể về thực đơn, kế hoạch tập luyện hay phân tích chỉ số sức khỏe?`;
    suggestedActions = ['Gợi ý thực đơn hôm nay', 'Lên lịch tập luyện', 'Phân tích chỉ số BMI'];
  }

  return {
    id: `ai_${Date.now()}`,
    sender: 'ai',
    text: replyText,
    timestamp: timeString,
    category,
    suggestedActions,
    disclaimer: medicalDisclaimer,
  };
};

