import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/theme/colors';
import { Shadows } from '@/theme/shadows';
import { BorderRadius, Spacing } from '@/theme/spacing';
import type { ChatConsentRecord, UpdateChatConsentInput } from '@/types/chat';

interface ChatConsentGateProps {
  consent: ChatConsentRecord | null;
  saving: boolean;
  errorMessage?: string | null;
  onConfirmConsent: (input: { aiProcessingConsent: boolean; healthDataConsent: boolean }) => Promise<unknown>;
  onRetryLoad?: () => void;
}

export function ChatConsentGate(props: ChatConsentGateProps) {
  const key = `${Boolean(props.consent?.aiProcessingConsent)}:${Boolean(props.consent?.healthDataConsent)}`;
  return <ChatConsentGateForm key={key} {...props} />;
}

function ChatConsentGateForm({
  consent,
  saving,
  errorMessage,
  onConfirmConsent,
  onRetryLoad,
}: ChatConsentGateProps) {
  // Khởi tạo từ trạng thái Backend, tuyệt đối không tự động gạt bật khi Backend trả false
  const [aiChecked, setAiChecked] = useState(Boolean(consent?.aiProcessingConsent));
  const [healthChecked, setHealthChecked] = useState(Boolean(consent?.healthDataConsent));

  if (!consent) {
    return (
      <View style={styles.gateLoadingWrap}>
        {errorMessage ? (
          <>
            <View style={styles.errorIconCircle}>
              <Ionicons name="cloud-offline-outline" size={28} color={Colors.error} />
            </View>
            <Text style={styles.gateTitle}>Không thể tải trạng thái quyền riêng tư</Text>
            <Text style={styles.gateDesc}>{errorMessage}</Text>
            {onRetryLoad ? (
              <Button
                title="Thử tải lại"
                onPress={onRetryLoad}
                variant="primary"
                size="md"
              />
            ) : null}
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.gateDesc}>Đang kiểm tra trạng thái quyền đồng ý từ máy chủ...</Text>
          </>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.gateScroll}
      contentContainerStyle={styles.gateContainer}
      showsVerticalScrollIndicator={false}>
      <View style={styles.heroWrap}>
        <View style={styles.heroIconCircle}>
          <Ionicons name="shield-checkmark" size={30} color={Colors.primary} />
        </View>
        <Text style={styles.gateTitle}>Thiết lập quyền sử dụng Trợ lý AI</Text>
        <Text style={styles.gateDesc}>
          Trước khi bắt đầu trò chuyện, vui lòng xem rõ cách dữ liệu hội thoại và nhật ký sức khỏe được xử lý.
        </Text>
      </View>

      {/* Lớp 1: Xử lý hội thoại bằng AI (Bắt buộc) */}
      <View style={[styles.consentCard, Shadows.subtle, aiChecked && styles.consentCardActive]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.badgeRequired}>
            <Text style={styles.badgeRequiredText}>Bắt buộc để dùng Chat</Text>
          </View>
          <Switch
            accessibilityLabel="Đồng ý xử lý hội thoại bằng AI"
            value={aiChecked}
            onValueChange={setAiChecked}
            disabled={saving}
            trackColor={{ false: Colors.border, true: Colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Text style={styles.cardTitle}>1. Đồng ý xử lý hội thoại bằng AI</Text>
        <Text style={styles.cardBody}>
          • Nội dung tin nhắn của bạn sẽ được gửi đến Backend của ứng dụng và xử lý bằng mô hình{' '}
          <Text style={styles.boldText}>HealthAI</Text> chạy qua dịch vụ AI cục bộ.
        </Text>
        <Text style={styles.cardBody}>
          • Lịch sử hội thoại được lưu trong cơ sở dữ liệu của ứng dụng để bạn có thể xem lại và quản lý.
        </Text>
      </View>

      {/* Lớp 2: Dữ liệu sức khỏe cá nhân (Tùy chọn) */}
      <View style={[styles.consentCard, Shadows.subtle, healthChecked && styles.consentCardActive]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.badgeOptional}>
            <Text style={styles.badgeOptionalText}>Tùy chọn cá nhân hóa</Text>
          </View>
          <Switch
            accessibilityLabel="Đồng ý cho phép AI sử dụng dữ liệu sức khỏe"
            value={healthChecked}
            onValueChange={setHealthChecked}
            disabled={saving}
            trackColor={{ false: Colors.border, true: Colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Text style={styles.cardTitle}>2. Cho phép AI tham khảo dữ liệu sức khỏe</Text>
        <Text style={styles.cardBody}>
          • Khi bật quyền này, Backend có thể truy vấn dữ liệu cần thiết từ{' '}
          <Text style={styles.boldText}>Dinh dưỡng (Nutrition)</Text>,{' '}
          <Text style={styles.boldText}>Vận động (Activity)</Text> và{' '}
          <Text style={styles.boldText}>Giấc ngủ (Sleep)</Text> để chọn lọc gửi tới Ollama Local khi câu hỏi yêu cầu.
        </Text>
        <Text style={styles.cardBody}>
          • Dữ liệu ngữ cảnh sức khỏe (Health Context) chỉ dùng cho lượt trả lời và{' '}
          <Text style={styles.boldText}>không được lưu vào ChatMessage</Text>.
        </Text>
        <Text style={styles.cardBody}>
          • Nếu không bật, bạn vẫn hỏi được kiến thức sức khỏe chung bình thường.
        </Text>
      </View>

      {errorMessage ? (
        <View style={styles.inlineErrorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
          <Text style={styles.inlineErrorText}>{errorMessage}</Text>
        </View>
      ) : null}

      <Button
        title="Xác nhận & Bắt đầu trò chuyện"
        onPress={() => {
          void onConfirmConsent({
            aiProcessingConsent: aiChecked,
            healthDataConsent: healthChecked,
          });
        }}
        disabled={!aiChecked || saving}
        loading={saving}
        variant="primary"
        size="lg"
        fullWidth
      />

      {!aiChecked ? (
        <Text style={styles.helperHint}>
          Hãy gạt bật mục 1 (Đồng ý xử lý hội thoại bằng AI) để kích hoạt nút bắt đầu. Bạn có thể thay đổi hoặc thu hồi cả hai quyền bất kỳ lúc nào.
        </Text>
      ) : null}
    </ScrollView>
  );
}

interface ChatConsentModalProps {
  visible: boolean;
  consent: ChatConsentRecord | null;
  saving: boolean;
  onClose: () => void;
  onToggleConsent: (patch: UpdateChatConsentInput) => Promise<unknown>;
}

export function ChatConsentModal({
  visible,
  consent,
  saving,
  onClose,
  onToggleConsent,
}: ChatConsentModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleGroup}>
              <Ionicons name="shield-checkmark" size={20} color={Colors.primary} />
              <Text style={styles.modalTitle}>Quản lý quyền đồng ý AI</Text>
            </View>
            <TouchableOpacity
              accessibilityLabel="Đóng quản lý quyền đồng ý"
              activeOpacity={0.7}
              disabled={saving}
              onPress={onClose}
              style={styles.closeIconBtn}>
              <Ionicons name="close" size={22} color={Colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalContent}>
            <Text style={styles.modalLead}>
              Mọi thay đổi được đồng bộ trực tiếp với máy chủ. Bạn có thể bật hoặc thu hồi từng quyền độc lập bất kỳ lúc nào.
            </Text>

            <View style={styles.settingItem}>
              <View style={styles.settingTextCol}>
                <View style={styles.settingTitleRow}>
                  <Text style={styles.settingTitle}>Xử lý hội thoại bằng AI</Text>
                  <View style={styles.badgeRequiredSmall}>
                    <Text style={styles.badgeRequiredText}>Bắt buộc</Text>
                  </View>
                </View>
                <Text style={styles.settingDesc}>
                  Gửi tin nhắn tới Backend để HealthAI xử lý và lưu lịch sử hội thoại. Nếu tắt, các lượt gửi mới sẽ ngừng hoạt động.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Công tắc quyền xử lý hội thoại AI"
                value={Boolean(consent?.aiProcessingConsent)}
                disabled={saving || !consent}
                onValueChange={(nextValue) => {
                  void onToggleConsent({ aiProcessingConsent: nextValue });
                }}
                trackColor={{ false: Colors.border, true: Colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.settingItem}>
              <View style={styles.settingTextCol}>
                <View style={styles.settingTitleRow}>
                  <Text style={styles.settingTitle}>Sử dụng dữ liệu sức khỏe cá nhân</Text>
                  <View style={styles.badgeOptionalSmall}>
                    <Text style={styles.badgeOptionalText}>Tùy chọn</Text>
                  </View>
                </View>
                <Text style={styles.settingDesc}>
                  Cho phép Backend chọn lọc dữ liệu Nutrition, Activity và Sleep khi câu hỏi yêu cầu (không lưu Health Context vào ChatMessage). Nếu tắt, AI chỉ trả lời kiến thức chung.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Công tắc quyền sử dụng dữ liệu sức khỏe"
                value={Boolean(consent?.healthDataConsent)}
                disabled={saving || !consent}
                onValueChange={(nextValue) => {
                  void onToggleConsent({ healthDataConsent: nextValue });
                }}
                trackColor={{ false: Colors.border, true: Colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            {saving ? (
              <View style={styles.syncingRow}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.syncingText}>Đang cập nhật và đồng bộ quyền từ máy chủ...</Text>
              </View>
            ) : null}

            {consent ? (
              <Text style={styles.policyMeta}>
                Phiên bản chính sách: {consent.policyVersion} • Trạng thái:{' '}
                {consent.aiProcessingConsent
                  ? consent.healthDataConsent
                    ? 'Đã bật AI & Dữ liệu sức khỏe'
                    : 'Đã bật AI (Chỉ kiến thức chung)'
                  : 'Đã thu hồi xử lý AI'}
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  gateLoadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  errorIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.heartLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateScroll: {
    flex: 1,
  },
  gateContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  heroWrap: {
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  heroIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  gateTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: 6,
  },
  gateDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  consentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  consentCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#FCFDFD',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  badgeRequired: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.round,
  },
  badgeRequiredSmall: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.round,
  },
  badgeRequiredText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  badgeOptional: {
    backgroundColor: Colors.waterLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.round,
  },
  badgeOptionalSmall: {
    backgroundColor: Colors.waterLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.round,
  },
  badgeOptionalText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.water,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  cardBody: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  boldText: {
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  inlineErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.heartLight,
    padding: Spacing.sm + 2,
    borderRadius: BorderRadius.md,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 12,
    color: Colors.error,
    lineHeight: 17,
  },
  helperHint: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.sm,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
    maxHeight: '82%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  modalTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  closeIconBtn: {
    padding: 4,
  },
  modalContent: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  modalLead: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  settingTextCol: {
    flex: 1,
  },
  settingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  settingDesc: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: Spacing.xs,
  },
  syncingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: Spacing.md,
  },
  syncingText: {
    fontSize: 12,
    color: Colors.primaryDark,
  },
  policyMeta: {
    fontSize: 11,
    color: Colors.textTertiary,
    marginTop: Spacing.md,
  },
});
