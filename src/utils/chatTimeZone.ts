export const isValidIanaTimeZone = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 100 || /^[+-]/.test(trimmed)) return false;
  if (/^(?:etc\/)?gmt[+-]/i.test(trimmed)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
};

export const resolveDeviceTimeZone = (
  resolver: () => string | undefined = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
): string | null => {
  try {
    const candidate = resolver()?.trim();
    return isValidIanaTimeZone(candidate) ? candidate : null;
  } catch {
    return null;
  }
};

let requestCounter = 0;

export const createClientRequestId = (prefix = 'chat'): string => {
  requestCounter = (requestCounter + 1) % 1_000_000;
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${requestCounter.toString(36)}-${randomPart}`;
};

export const formatChatTimestamp = (isoString: string, timeZone?: string | null): string => {
  const date = new Date(isoString);
  if (!Number.isFinite(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      ...(timeZone && isValidIanaTimeZone(timeZone) ? { timeZone } : {}),
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  } catch {
    return '';
  }
};

export const formatConversationUpdatedAt = (isoString: string, timeZone?: string | null): string => {
  const date = new Date(isoString);
  if (!Number.isFinite(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      ...(timeZone && isValidIanaTimeZone(timeZone) ? { timeZone } : {}),
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  } catch {
    return '';
  }
};

const stripVietnameseAccents = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

/**
 * Gợi ý phía giao diện để hiển thị lời nhắc bật quyền dữ liệu sức khỏe khi người dùng
 * đặt câu hỏi về nhật ký cá nhân lúc healthDataConsent đang tắt.
 * Lưu ý: Hàm này KHÔNG chặn gửi tin nhắn và KHÔNG tự truy vấn dữ liệu sức khỏe ở Frontend.
 */
export const looksLikePersonalHealthQuestion = (question: string): boolean => {
  const text = stripVietnameseAccents(question);
  if (/\b(la gi|loi ich|vi sao can|tai sao can|cong thuc|nen ngu bao nhieu)\b/.test(text)) {
    return false;
  }
  const hasPersonalCue =
    /\b(toi|minh|cua em|cua toi|hom nay|hom qua|dem qua|gan day|7 ngay|tuan nay|da ghi|da an|da uong|da tap|da di|da ngu|\d{1,2}\/\d{1,2}|\d{4}-\d{1,2}-\d{1,2})\b/.test(
      text,
    );
  const hasHealthDomainCue =
    /\b(an|bua|dinh duong|protein|dam|tinh bot|carbs?|fat|chat beo|uong|nuoc|calo|kcal|buoc|van dong|tap|chay|di bo|dap xe|quang duong|dot|tieu hao|ngu|giac ngu|thuc day|phien ngu|suc khoe|muc tieu)\b/.test(
      text,
    );
  return hasPersonalCue && hasHealthDomainCue;
};
