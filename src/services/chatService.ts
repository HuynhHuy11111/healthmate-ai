import { ChatMessage, ChatCategory } from '@/types/chat';
import { UserProfile } from '@/types/user';
import { DailyNutrition } from '@/types/nutrition';
import { DailyActivity } from '@/types/activity';
import { DailySleep } from '@/types/sleep';

export interface UserHealthSnapshot {
  user: UserProfile;
  nutrition: DailyNutrition;
  activity: DailyActivity;
  sleep: DailySleep;
}

export interface ChatSession {
  id: string;
  title: string;
  lastMessage: string;
  updatedAt: string;
  messageCount: number;
}

/**
 * Interface trừu tượng cho Chat Service.
 * Sau này khi có Backend thật, chỉ cần tạo ApiChatService implements IChatService
 * mà không cần phải thay đổi bất kỳ UI Component nào!
 */
export interface IChatService {
  sendMessage(userPrompt: string, healthSnapshot: UserHealthSnapshot): Promise<ChatMessage>;
  getInitialMessages(user: UserProfile): Promise<ChatMessage[]>;
  getSessions(): Promise<ChatSession[]>;
  clearHistory(): Promise<void>;
}

export const AI_DEMO_DISCLAIMER =
  '[Bản Demo Thử Nghiệm] Câu trả lời do hệ thống mô phỏng tự động dựa trên dữ liệu sức khỏe mẫu của bạn. Không cung cấp chẩn đoán y khoa hoặc kê đơn điều trị. Hãy tham vấn ý kiến bác sĩ khi cần.';

export class MockChatService implements IChatService {
  private history: ChatMessage[] = [];

  async getInitialMessages(user: UserProfile): Promise<ChatMessage[]> {
    const welcomeMsg: ChatMessage = {
      id: 'ai_welcome_init',
      sender: 'ai',
      text: `Xin chào ${user.name}! Tôi là AI Health Assistant của bạn. Tôi đã đồng bộ các chỉ số thể trạng (BMI ${user.bmi}, mục tiêu ${user.healthGoal === 'weight_loss' ? 'Giảm mỡ' : 'Tăng cơ'}) và sẵn sàng hỗ trợ bạn về thực đơn, bài tập và giấc ngủ hôm nay.`,
      timestamp: '08:00',
      category: 'general',
      disclaimer: AI_DEMO_DISCLAIMER,
      suggestedActions: [
        'Hôm nay tôi nên ăn bao nhiêu calo?',
        'Tôi nên ngủ bao nhiêu tiếng?',
        'Gợi ý lịch tập luyện cho tôi.',
      ],
    };
    return [welcomeMsg];
  }

  async getSessions(): Promise<ChatSession[]> {
    return [
      {
        id: 'session_1',
        title: 'Hội thoại hôm nay',
        lastMessage: 'Đánh giá dinh dưỡng và calo',
        updatedAt: 'Vừa xong',
        messageCount: 4,
      },
      {
        id: 'session_2',
        title: 'Tư vấn bài tập Gym kháng lực',
        lastMessage: 'Lịch tập 4 buổi/tuần',
        updatedAt: 'Hôm qua',
        messageCount: 8,
      },
      {
        id: 'session_3',
        title: 'Thực đơn giảm mỡ thâm hụt calo',
        lastMessage: 'Gợi ý món ăn ít tinh bột nhanh',
        updatedAt: '3 ngày trước',
        messageCount: 6,
      },
    ];
  }

  async clearHistory(): Promise<void> {
    this.history = [];
  }

  async sendMessage(userPrompt: string, healthSnapshot: UserHealthSnapshot): Promise<ChatMessage> {
    // Giả lập độ trễ phản hồi tự nhiên (400ms)
    await new Promise((resolve) => setTimeout(resolve, 450));

    const lower = userPrompt.toLowerCase();
    const now = new Date();
    const timeString = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const { user, nutrition, activity, sleep } = healthSnapshot;

    const remainingCal = Math.max(0, nutrition.targetCalories - nutrition.consumedCalories + nutrition.burnedCalories);
    let replyText = '';
    let category: ChatCategory = 'general';
    let suggestedActions: string[] = [];

    // Keyword 1: Hôm nay tôi nên ăn bao nhiêu calo?
    if (lower.includes('bao nhiêu calo') || lower.includes('mục tiêu calo')) {
      category = 'nutrition';
      replyText =
        `Dựa trên mục tiêu ${user.healthGoal === 'weight_loss' ? 'Giảm mỡ & Giữ dáng' : 'Duy trì thể trạng'} và chỉ số TDEE (${user.tdee} kcal) của bạn:\n\n` +
        `• Mục tiêu calo nạp mỗi ngày: ${user.dailyCalorieTarget} kcal.\n` +
        `• Bạn đã nạp hôm nay: ${nutrition.consumedCalories} kcal.\n` +
        `• Đã đốt cháy qua vận động: +${nutrition.burnedCalories} kcal.\n` +
        `👉 Số calo bạn còn được phép nạp trong ngày: ${remainingCal} kcal.\n\n` +
        `Lời khuyên: Chia đều số calo còn lại cho bữa xế và bữa tối, ưu tiên nguồn đạm nạc (ức gà, cá hồi) và rau xanh.`;
      suggestedActions = ['Đánh giá bữa ăn hôm nay.', 'Gợi ý thực đơn bữa tối'];

    // Keyword 2: Tôi nên ngủ bao nhiêu tiếng?
    } else if (lower.includes('ngủ bao nhiêu') || lower.includes('giấc ngủ') || lower.includes('giờ ngủ')) {
      category = 'sleep';
      replyText =
        `Với độ tuổi ${user.age} tuổi (nhóm người trưởng thành 18 - 64 tuổi):\n\n` +
        `• Thời lượng ngủ khuyến nghị khoa học: 7 - 9 giờ / đêm.\n` +
        `• Mục tiêu hiện tại của bạn: ${sleep.targetHours} giờ / đêm.\n` +
        `• Đêm qua bạn đã ngủ: ${(sleep.durationMinutes / 60).toFixed(1)} giờ (từ ${sleep.bedtime} đến ${sleep.wakeTime}).\n\n` +
        `Chất lượng giấc ngủ đêm qua được đánh giá: ${sleep.quality === 'good' ? 'Tốt (Ngủ sâu)' : 'Cần cải thiện'}. Hãy duy trì thói quen tắt màn hình điện thoại trước khi ngủ 30 phút để tăng chu kỳ ngủ sâu (Deep Sleep).`;
      suggestedActions = ['Mẹo ngủ sâu hơn', 'Xem biểu đồ tuần giấc ngủ'];

    // Keyword 3: Gợi ý lịch tập luyện cho tôi
    } else if (lower.includes('lịch tập') || lower.includes('tập luyện') || lower.includes('bài tập')) {
      category = 'fitness';
      replyText =
        `Dựa trên mức vận động hiện tại (${user.activityLevel === 'moderate' ? 'Vừa phải' : 'Năng động'}) và mục tiêu cân nặng ${user.targetWeightKg} kg, tôi đề xuất lịch tập 4 buổi/tuần:\n\n` +
        `• Thứ 2: Kháng lực thân trên (Ngực, Lưng, Tay) — 45 phút.\n` +
        `• Thứ 4: Kháng lực thân dưới (Chân, Đùi, Mông, Bụng) — 45 phút.\n` +
        `• Thứ 6: Cardio ngắt quãng HIIT hoặc Chạy bộ — 30 phút (~250 kcal).\n` +
        `• Chủ nhật: Yoga phục hồi, giãn cơ hoặc đi bộ nhẹ nhàng 5 km.\n\n` +
        `Hôm nay bạn đã đi được ${activity.steps.toLocaleString()} / ${activity.stepTarget.toLocaleString()} bước. Hãy duy trì nhé!`;
      suggestedActions = ['Ghi nhận bài tập hôm nay', 'Tôi đã hoàn thành mục tiêu chưa?'];

    // Keyword 4: Đánh giá bữa ăn hôm nay
    } else if (lower.includes('đánh giá bữa ăn') || lower.includes('thực đơn') || lower.includes('dinh dưỡng')) {
      category = 'nutrition';
      const proteinRate = Math.round((nutrition.proteinCurrentG / nutrition.proteinTargetG) * 100);
      replyText =
        `Tổng quan dinh dưỡng hôm nay của bạn:\n\n` +
        `• Tổng năng lượng: ${nutrition.consumedCalories} / ${nutrition.targetCalories} kcal.\n` +
        `• Đạm (Protein): ${nutrition.proteinCurrentG}g / ${nutrition.proteinTargetG}g (${proteinRate}% mục tiêu).\n` +
        `• Tinh bột (Carbs): ${nutrition.carbsCurrentG}g / ${nutrition.carbsTargetG}g.\n` +
        `• Chất béo (Fat): ${nutrition.fatCurrentG}g / ${nutrition.fatTargetG}g.\n\n` +
        `Nhận xét: Lượng đạm hôm nay ${proteinRate >= 70 ? 'rất tốt, hỗ trợ phục hồi cơ bắp' : 'hơi thấp, bạn nên bổ sung thêm trứng, ức gà hoặc sữa chua'}. Bữa tối bạn nên ăn nhẹ để hệ tiêu hóa nghỉ ngơi trước 20:00.`;
      suggestedActions = ['Hôm nay tôi nên ăn bao nhiêu calo?', '+ Thêm món ăn vào bữa tối'];

    // Keyword 5: Tôi đã hoàn thành mục tiêu chưa?
    } else if (lower.includes('hoàn thành mục tiêu') || lower.includes('tiến độ') || lower.includes('mục tiêu chưa')) {
      category = 'general';
      const stepPct = Math.round((activity.steps / activity.stepTarget) * 100);
      const waterPct = Math.round((nutrition.waterConsumedMl / nutrition.waterTargetMl) * 100);
      const calPct = Math.round((nutrition.consumedCalories / nutrition.targetCalories) * 100);

      replyText =
        `Tiến độ mục tiêu sức khỏe hôm nay của bạn:\n\n` +
        `1. Bước chân: ${activity.steps.toLocaleString()} / ${activity.stepTarget.toLocaleString()} bước (${stepPct}% ${stepPct >= 80 ? '✓ Gần đạt' : '• Tiếp tục cố gắng'}).\n` +
        `2. Nước uống: ${(nutrition.waterConsumedMl / 1000).toFixed(1)} / ${(nutrition.waterTargetMl / 1000).toFixed(1)}L (${waterPct}% ${waterPct >= 70 ? '✓ Rất tốt' : '• Cần uống thêm'}).\n` +
        `3. Calo nạp: ${nutrition.consumedCalories} / ${nutrition.targetCalories} kcal (${calPct}% • Kiểm soát tốt).\n` +
        `4. Vận động: ${activity.activeMinutes} / ${activity.activeTargetMinutes} phút.\n\n` +
        `👉 Bạn đang duy trì phong độ rất tốt! Chỉ cần uống thêm ~500ml nước và đi dạo 15 phút là hoàn thành 100% mục tiêu ngày!`;
      suggestedActions = ['Gợi ý lịch tập luyện cho tôi.', 'Hôm nay tôi nên ăn bao nhiêu calo?'];

    // Mặc định phản hồi chung
    } else {
      replyText =
        `Tôi đã ghi nhận câu hỏi của bạn: "${userPrompt}".\n\n` +
        `Với vai trò Trợ lý Sức khỏe Cá nhân hóa, tôi có thể phân tích chi tiết lượng calo còn lại (${remainingCal} kcal), số bước chân (${activity.steps.toLocaleString()} bước) hoặc đưa ra thực đơn bữa ăn phù hợp cho bạn.`;
      suggestedActions = [
        'Hôm nay tôi nên ăn bao nhiêu calo?',
        'Đánh giá bữa ăn hôm nay.',
        'Tôi đã hoàn thành mục tiêu chưa?',
      ];
    }

    return {
      id: `ai_${Date.now()}`,
      sender: 'ai',
      text: replyText,
      timestamp: timeString,
      category,
      suggestedActions,
      disclaimer: AI_DEMO_DISCLAIMER,
    };
  }
}

export const chatService: IChatService = new MockChatService();

