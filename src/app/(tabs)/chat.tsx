import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ChatConsentGate, ChatConsentModal } from '@/components/chat/ChatConsentCards';
import { ChatMarkdown } from '@/components/chat/ChatMarkdown';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { useChatSession } from '@/hooks/useChatSession';
import { CHAT_INPUT_MAX_LENGTH } from '@/services/chat.service';
import { Colors } from '@/theme/colors';
import { Shadows } from '@/theme/shadows';
import { BorderRadius, Spacing } from '@/theme/spacing';
import {
  formatChatTimestamp,
  formatConversationUpdatedAt,
} from '@/utils/chatTimeZone';

const OPTIONAL_EXAMPLES = [
  'Protein có vai trò gì đối với cơ bắp?',
  'Hôm nay tôi đã ăn bao nhiêu calo?',
  'Hôm nay tôi đi được bao nhiêu bước?',
  'Đêm qua tôi ngủ bao nhiêu tiếng?',
];

export default function ChatScreen() {
  const { status, authUser } = useAuth();

  if (status === 'guest') {
    return <GuestChatScreen />;
  }

  if (status !== 'authenticated' || !authUser) {
    return null;
  }

  return <AuthenticatedChatScreen key={authUser.id} accountId={authUser.id} />;
}

function GuestChatScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.aiAvatarCircle}>
            <Ionicons name="sparkles" size={20} color={Colors.primary} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.aiTitle}>HealthMate AI</Text>
            <Text style={styles.statusText}>Chế độ khách • Yêu cầu đăng nhập</Text>
          </View>
        </View>
      </View>

      <View style={styles.guestBody}>
        <View style={styles.guestIconCircle}>
          <Ionicons name="lock-closed-outline" size={32} color={Colors.primary} />
        </View>
        <Text style={styles.guestTitle}>Đăng nhập để trò chuyện cùng AI</Text>
        <Text style={styles.guestDesc}>
          Trợ lý HealthAI quản lý quyền đồng ý và lịch sử hội thoại riêng biệt cho từng tài khoản. Chế độ khách không gửi dữ liệu lên máy chủ Chat.
        </Text>
        <View style={styles.guestActions}>
          <Button
            title="Đăng nhập tài khoản"
            onPress={() => router.push('/(auth)/login')}
            variant="primary"
            size="lg"
            fullWidth
          />
          <Button
            title="Tạo tài khoản mới"
            onPress={() => router.push('/(auth)/register')}
            variant="outline"
            size="md"
            fullWidth
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

function AuthenticatedChatScreen({ accountId }: { accountId: string }) {
  const router = useRouter();
  const { logout } = useAuth();
  const chat = useChatSession(accountId);

  const [inputText, setInputText] = useState('');
  const [conversationsModalOpen, setConversationsModalOpen] = useState(false);
  const [consentModalOpen, setConsentModalOpen] = useState(false);

  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const lastBottomMessageIdRef = useRef<string | null>(null);
  const scrollOffsetYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const prependingOlderRef = useRef<{ prevHeight: number; prevOffset: number } | null>(null);

  const aiAllowed = Boolean(chat.consent?.aiProcessingConsent);
  const healthAllowed = Boolean(chat.consent?.healthDataConsent);

  // Chỉ tự động cuộn xuống cuối khi có tin nhắn mới ở cuối hoặc khi bắt đầu gửi,
  // KHÔNG cuộn xuống cuối khi đang tải thêm tin nhắn cũ ở đầu trang.
  useEffect(() => {
    if (prependingOlderRef.current) return;
    const newestId = chat.messages.at(-1)?.id ?? null;
    if (chat.sending || (newestId && newestId !== lastBottomMessageIdRef.current)) {
      lastBottomMessageIdRef.current = newestId;
      const timer = setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 80);
      return () => clearTimeout(timer);
    }
    lastBottomMessageIdRef.current = newestId;
  }, [chat.messages, chat.sending]);

  const handleLoadOlder = async () => {
    if (!chat.hasOlderMessages || chat.loadingOlderMessages) return;
    prependingOlderRef.current = {
      prevHeight: contentHeightRef.current,
      prevOffset: scrollOffsetYRef.current,
    };
    const loaded = await chat.loadOlderMessages();
    if (!loaded) {
      prependingOlderRef.current = null;
    }
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    scrollOffsetYRef.current = offsetY;
    if (offsetY <= 20 && chat.hasOlderMessages && !chat.loadingOlderMessages && !chat.loadingMessages) {
      void handleLoadOlder();
    }
  };

  const handleContentSizeChange = (_width: number, newHeight: number) => {
    const prepending = prependingOlderRef.current;
    contentHeightRef.current = newHeight;
    if (prepending) {
      const delta = Math.max(0, newHeight - prepending.prevHeight);
      scrollViewRef.current?.scrollTo({
        y: prepending.prevOffset + delta,
        animated: false,
      });
      prependingOlderRef.current = null;
    }
  };

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || chat.sending || chat.pendingTurn) return;
    setInputText('');
    await chat.sendMessage(trimmed);
  };

  const handleDiscardFailedAndEdit = () => {
    if (chat.pendingTurn) {
      setInputText(chat.pendingTurn.content);
    }
    chat.dismissPendingTurn();
  };

  const handleCreateNewConversation = async () => {
    const created = await chat.createConversation();
    if (created) {
      lastBottomMessageIdRef.current = null;
      setConversationsModalOpen(false);
    }
  };

  const handleConfirmDeleteConversation = (conversationId: string, title: string) => {
    Alert.alert(
      'Xóa cuộc hội thoại',
      `Bạn có chắc chắn muốn xóa vĩnh viễn "${title}"? Thao tác này không thể hoàn tác.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void chat.deleteConversation(conversationId);
          },
        },
      ],
    );
  };

  const handleRelogin = async () => {
    try {
      await logout();
      router.replace('/(auth)/login');
    } catch {
      router.replace('/(auth)/welcome');
    }
  };

  const statusLabel = chat.initializing
    ? 'Đang kết nối...'
    : !aiAllowed
    ? 'Chưa cấp quyền xử lý AI'
    : healthAllowed
    ? 'HealthAI • Có dữ liệu sức khỏe'
    : 'HealthAI • Chỉ kiến thức chung';

  const inputDisabled =
    !aiAllowed || chat.sending || Boolean(chat.pendingTurn) || chat.sessionExpired;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.aiAvatarCircle}>
            <Ionicons name="sparkles" size={19} color={Colors.primary} />
            <View
              style={[
                styles.onlineDot,
                { backgroundColor: aiAllowed ? Colors.success : Colors.warning },
              ]}
            />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.aiTitle} numberOfLines={1}>
              HealthMate AI
            </Text>
            <Text style={styles.statusText} numberOfLines={1}>
              {statusLabel}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            accessibilityLabel="Tạo cuộc hội thoại mới"
            activeOpacity={0.7}
            disabled={!aiAllowed || chat.creatingConversation || chat.sending}
            onPress={() => {
              void handleCreateNewConversation();
            }}
            style={[
              styles.headerIconBtn,
              (!aiAllowed || chat.creatingConversation || chat.sending) && styles.headerIconBtnDisabled,
            ]}>
            {chat.creatingConversation ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <Ionicons name="add" size={20} color={Colors.primary} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityLabel="Mở danh sách hội thoại"
            activeOpacity={0.7}
            disabled={!aiAllowed}
            onPress={() => {
              setConversationsModalOpen(true);
              void chat.refreshConversations();
            }}
            style={[styles.headerIconBtn, !aiAllowed && styles.headerIconBtnDisabled]}>
            <Ionicons name="chatbubbles-outline" size={18} color={Colors.textPrimary} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityLabel="Quản lý quyền đồng ý AI"
            activeOpacity={0.7}
            onPress={() => setConsentModalOpen(true)}
            style={styles.headerIconBtn}>
            <Ionicons
              name={healthAllowed ? 'shield-checkmark' : 'shield-outline'}
              size={18}
              color={aiAllowed ? Colors.primary : Colors.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Lưu ý y tế ngắn gọn */}
      <View style={styles.disclaimerBar}>
        <Ionicons name="information-circle-outline" size={14} color={Colors.textSecondary} />
        <Text style={styles.disclaimerText} numberOfLines={2}>
          Thông tin hỗ trợ lối sống, không thay thế chẩn đoán hay kê đơn y khoa.
        </Text>
      </View>

      {/* Nếu phiên đăng nhập hết hạn */}
      {chat.sessionExpired ? (
        <View style={styles.expiredWrap}>
          <Ionicons name="alert-circle-outline" size={36} color={Colors.error} />
          <Text style={styles.expiredTitle}>Phiên đăng nhập đã hết hạn</Text>
          <Text style={styles.expiredDesc}>
            Dữ liệu trò chuyện trên màn hình đã được xóa để bảo vệ quyền riêng tư. Vui lòng đăng nhập lại để tiếp tục.
          </Text>
          <Button title="Đăng nhập lại" onPress={() => void handleRelogin()} variant="primary" />
        </View>
      ) : !aiAllowed ? (
        /* Màn hình yêu cầu đồng ý Lớp 1 trước khi sử dụng AI */
        <ChatConsentGate
          consent={chat.consent}
          saving={chat.consentSaving}
          errorMessage={chat.error?.message}
          onConfirmConsent={(next) => chat.updateConsent(next)}
          onRetryLoad={() => {
            void chat.refreshConsent();
          }}
        />
      ) : (
        /* Giao diện hội thoại chính khi đã đồng ý xử lý AI */
        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}>
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesScroll}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onScroll={handleScroll}
            scrollEventThrottle={48}
            onContentSizeChange={handleContentSizeChange}>
            {/* Nút tải tin nhắn cũ hơn */}
            {chat.hasOlderMessages ? (
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={chat.loadingOlderMessages}
                onPress={() => {
                  void handleLoadOlder();
                }}
                style={styles.loadOlderBtn}>
                {chat.loadingOlderMessages ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : (
                  <Ionicons name="arrow-up-outline" size={14} color={Colors.primary} />
                )}
                <Text style={styles.loadOlderText}>
                  {chat.loadingOlderMessages ? 'Đang tải tin nhắn cũ...' : 'Tải tin nhắn cũ hơn'}
                </Text>
              </TouchableOpacity>
            ) : null}

            {/* Đang tải lịch sử cuộc hội thoại */}
            {chat.loadingMessages ? (
              <View style={styles.loadingThreadBox}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.loadingThreadText}>Đang tải lịch sử cuộc hội thoại...</Text>
              </View>
            ) : chat.messages.length === 0 ? (
              /* Trạng thái hội thoại mới / trống */
              <View style={styles.emptyStateWrap}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="sparkles-outline" size={30} color={Colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>Bắt đầu cuộc trò chuyện mới</Text>
                <Text style={styles.emptySubtitle}>
                  Nhập bất kỳ câu hỏi tự nhiên nào bằng tiếng Việt về dinh dưỡng, vận động hoặc giấc ngủ.
                  {healthAllowed
                    ? ' AI sẽ tự động tham khảo nhật ký sức khỏe của bạn khi câu hỏi cần thiết.'
                    : ' Hiện tại quyền dữ liệu sức khỏe đang tắt nên AI chỉ trả lời kiến thức chung.'}
                </Text>

                <View style={styles.examplesWrap}>
                  <Text style={styles.examplesLabel}>Ví dụ tham khảo (không bắt buộc):</Text>
                  {OPTIONAL_EXAMPLES.map((example) => (
                    <TouchableOpacity
                      key={example}
                      activeOpacity={0.75}
                      onPress={() => setInputText(example)}
                      style={styles.exampleChip}>
                      <Text style={styles.exampleChipText}>{example}</Text>
                      <Ionicons name="create-outline" size={14} color={Colors.primary} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : (
              /* Danh sách tin nhắn theo thứ tự thời gian */
              chat.messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isFailedTurn = isUser && msg.status === 'retryable_failed';
                const isProcessingTurn = isUser && msg.status === 'processing';
                const timeText = formatChatTimestamp(msg.createdAt, chat.deviceTimeZone);

                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.bubbleRow,
                      isUser ? styles.userBubbleRow : styles.assistantBubbleRow,
                    ]}>
                    {!isUser ? (
                      <View style={styles.assistantAvatar}>
                        <Ionicons name="sparkles" size={12} color="#FFFFFF" />
                      </View>
                    ) : null}

                    <View
                      style={[
                        styles.bubble,
                        isUser ? styles.userBubble : styles.assistantBubble,
                        isFailedTurn && styles.failedUserBubble,
                        Shadows.subtle,
                      ]}>
                      {isUser ? (
                        <Text style={[styles.bubbleText, styles.userBubbleText]}>{msg.content}</Text>
                      ) : (
                        <ChatMarkdown content={msg.content} />
                      )}

                      <View style={styles.bubbleMetaRow}>
                        {timeText ? (
                          <Text
                            style={[
                              styles.bubbleTime,
                              isUser ? styles.userBubbleTime : styles.assistantBubbleTime,
                            ]}>
                            {timeText}
                          </Text>
                        ) : null}
                        {isProcessingTurn ? (
                          <Text style={styles.userStatusTag}> • Đang gửi</Text>
                        ) : isFailedTurn ? (
                          <Text style={styles.userStatusTag}> • Chưa hoàn tất</Text>
                        ) : null}
                      </View>
                    </View>
                  </View>
                );
              })
            )}

            {/* Trạng thái AI đang xử lý */}
            {chat.sending ? (
              <View style={styles.assistantBubbleRow}>
                <View style={styles.assistantAvatar}>
                  <Ionicons name="sparkles" size={12} color="#FFFFFF" />
                </View>
                <View style={[styles.bubble, styles.assistantBubble, styles.typingBubble]}>
                  <View style={styles.typingTopRow}>
                    <ActivityIndicator size="small" color={Colors.primary} />
                    <Text style={styles.typingText}>HealthAI đang trả lời...</Text>
                  </View>
                  <Text style={styles.typingSubtext}>Đang xử lý câu hỏi của bạn, vui lòng chờ trong giây lát.</Text>
                  {chat.isSlowResponse ? (
                    <Text style={styles.slowNoticeText}>
                      Mô hình cục bộ đang phân tích lâu hơn bình thường, vui lòng chờ thêm giây lát...
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Thông báo giải thích khi hỏi dữ liệu cá nhân nhưng chưa bật healthDataConsent */}
            {chat.personalHealthHintVisible && !healthAllowed ? (
              <View style={[styles.healthConsentNotice, Shadows.subtle]}>
                <View style={styles.noticeHeaderRow}>
                  <Ionicons name="fitness-outline" size={18} color={Colors.primaryDark} />
                  <Text style={styles.noticeTitle}>Quyền dữ liệu sức khỏe đang tắt</Text>
                  <TouchableOpacity
                    accessibilityLabel="Đóng thông báo quyền sức khỏe"
                    onPress={chat.dismissPersonalHealthHint}>
                    <Ionicons name="close" size={18} color={Colors.textSecondary} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.noticeDesc}>
                  Bạn vừa đặt câu hỏi liên quan đến nhật ký cá nhân, nhưng chưa cấp quyền sử dụng dữ liệu sức khỏe nên AI không truy vấn Nutrition, Activity hay Sleep. Nếu muốn AI trả lời theo số liệu của bạn, hãy bật quyền này rồi chủ động gửi câu hỏi mới.
                </Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setConsentModalOpen(true)}
                  style={styles.noticeActionBtn}>
                  <Ionicons name="shield-checkmark-outline" size={15} color={Colors.primaryDark} />
                  <Text style={styles.noticeActionText}>Mở cài đặt quyền dữ liệu sức khỏe</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Thẻ hiển thị lỗi & Nút thử lại giữ nguyên clientRequestId */}
            {chat.error && !chat.sending ? (
              <View style={styles.errorBanner}>
                <View style={styles.errorHeaderRow}>
                  <Ionicons name="warning-outline" size={18} color={Colors.error} />
                  <Text style={styles.errorBannerText}>{chat.error.message}</Text>
                </View>

                <View style={styles.errorActionsRow}>
                  {chat.error.retryable && chat.pendingTurn ? (
                    <>
                      <TouchableOpacity
                        accessibilityLabel="Thử gửi lại câu hỏi"
                        activeOpacity={0.8}
                        onPress={() => {
                          void chat.retryPendingTurn();
                        }}
                        style={styles.retryBtn}>
                        <Ionicons name="refresh" size={14} color="#FFFFFF" />
                        <Text style={styles.retryBtnText}>Thử gửi lại</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityLabel="Sửa hoặc đặt câu hỏi mới"
                        activeOpacity={0.75}
                        onPress={handleDiscardFailedAndEdit}
                        style={styles.discardTurnBtn}>
                        <Text style={styles.discardTurnText}>Sửa câu hỏi</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={chat.clearError}
                      style={styles.discardTurnBtn}>
                      <Text style={styles.discardTurnText}>Đã hiểu</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : null}

            <View style={styles.bottomSpacer} />
          </ScrollView>

          {/* Thanh nhập câu hỏi tiếng Việt tự nhiên */}
          <View style={styles.inputBarWrap}>
            <View style={styles.inputRow}>
              <TextInput
                accessibilityLabel="Ô nhập câu hỏi cho HealthMate AI"
                placeholder={
                  chat.pendingTurn
                    ? 'Hãy nhấn Thử gửi lại hoặc Sửa câu hỏi ở trên...'
                    : 'Nhập câu hỏi tiếng Việt cho HealthMate AI...'
                }
                placeholderTextColor={Colors.textTertiary}
                value={inputText}
                onChangeText={setInputText}
                editable={!inputDisabled}
                multiline
                maxLength={CHAT_INPUT_MAX_LENGTH}
                style={[styles.textInput, inputDisabled && styles.textInputDisabled]}
              />

              <TouchableOpacity
                accessibilityLabel="Gửi câu hỏi"
                activeOpacity={0.75}
                disabled={inputDisabled || !inputText.trim()}
                onPress={() => {
                  void handleSend();
                }}
                style={[
                  styles.sendBtn,
                  (inputDisabled || !inputText.trim()) && styles.sendBtnDisabled,
                ]}>
                <Ionicons
                  name="send"
                  size={17}
                  color={inputDisabled || !inputText.trim() ? Colors.textTertiary : '#FFFFFF'}
                />
              </TouchableOpacity>
            </View>

            {inputText.length >= 240 ? (
              <Text style={styles.charCounter}>
                {inputText.length}/{CHAT_INPUT_MAX_LENGTH} ký tự
              </Text>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Modal Lịch sử hội thoại */}
      <Modal
        visible={conversationsModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setConversationsModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleGroup}>
                <Ionicons name="chatbubbles" size={20} color={Colors.primary} />
                <Text style={styles.modalTitle}>Danh sách hội thoại</Text>
              </View>
              <TouchableOpacity
                accessibilityLabel="Đóng danh sách hội thoại"
                onPress={() => setConversationsModalOpen(false)}
                style={styles.closeBtn}>
                <Ionicons name="close" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={chat.creatingConversation || chat.sending}
              onPress={() => {
                void handleCreateNewConversation();
              }}
              style={styles.newConvButton}>
              {chat.creatingConversation ? (
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : (
                <Ionicons name="add-circle" size={20} color={Colors.primary} />
              )}
              <Text style={styles.newConvButtonText}>Tạo cuộc hội thoại mới</Text>
            </TouchableOpacity>

            <ScrollView style={styles.convScroll} showsVerticalScrollIndicator={false}>
              {chat.loadingConversations && chat.conversations.length === 0 ? (
                <View style={styles.convEmptyWrap}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                  <Text style={styles.convEmptyText}>Đang tải danh sách hội thoại...</Text>
                </View>
              ) : chat.conversations.length === 0 ? (
                <View style={styles.convEmptyWrap}>
                  <Text style={styles.convEmptyText}>Chưa có cuộc hội thoại nào được lưu.</Text>
                </View>
              ) : (
                chat.conversations.map((conv) => {
                  const isActive = conv.id === chat.activeConversationId;
                  const isDeleting = conv.id === chat.deletingConversationId;
                  return (
                    <View
                      key={conv.id}
                      style={[styles.convItem, isActive && styles.convItemActive]}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        disabled={isDeleting || chat.sending}
                        onPress={() => {
                          lastBottomMessageIdRef.current = null;
                          setConversationsModalOpen(false);
                          void chat.selectConversation(conv.id);
                        }}
                        style={styles.convMainTouch}>
                        <View style={styles.convTitleRow}>
                          <Text
                            style={[styles.convTitle, isActive && styles.convTitleActive]}
                            numberOfLines={1}>
                            {conv.title}
                          </Text>
                          {isActive ? (
                            <View style={styles.activeTag}>
                              <Text style={styles.activeTagText}>Đang mở</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.convTime}>
                          Cập nhật: {formatConversationUpdatedAt(conv.lastMessageAt, chat.deviceTimeZone)}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        accessibilityLabel={`Xóa hội thoại ${conv.title}`}
                        activeOpacity={0.7}
                        disabled={isDeleting || chat.sending}
                        onPress={() => handleConfirmDeleteConversation(conv.id, conv.title)}
                        style={styles.deleteConvBtn}>
                        {isDeleting ? (
                          <ActivityIndicator size="small" color={Colors.error} />
                        ) : (
                          <Ionicons name="trash-outline" size={18} color={Colors.error} />
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}

              {chat.hasMoreConversations ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  disabled={chat.loadingMoreConversations}
                  onPress={() => {
                    void chat.loadMoreConversations();
                  }}
                  style={styles.loadMoreConvBtn}>
                  {chat.loadingMoreConversations ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <Text style={styles.loadMoreConvText}>Tải thêm hội thoại cũ hơn</Text>
                  )}
                </TouchableOpacity>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal Quản lý & Thu hồi hai lớp Consent */}
      <ChatConsentModal
        visible={consentModalOpen}
        consent={chat.consent}
        saving={chat.consentSaving}
        onClose={() => setConsentModalOpen(false)}
        onToggleConsent={(patch) => chat.updateConsent(patch)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: Spacing.xs,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  headerTextWrap: {
    flex: 1,
  },
  aiAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  aiTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  statusText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '500',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerIconBtnDisabled: {
    opacity: 0.45,
  },
  disclaimerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    backgroundColor: Colors.cardSubtle,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 15,
  },
  guestBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  guestIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  guestTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  guestDesc: {
    fontSize: 13,
    lineHeight: 20,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  guestActions: {
    width: '100%',
    gap: Spacing.sm,
  },
  expiredWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  expiredTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  expiredDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  keyboardContainer: {
    flex: 1,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  loadOlderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.round,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  loadOlderText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  loadingThreadBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: Spacing.xl,
  },
  loadingThreadText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  emptyStateWrap: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.sm,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm + 2,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  examplesWrap: {
    width: '100%',
    gap: 8,
  },
  examplesLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  exampleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  exampleChipText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textPrimary,
    paddingRight: Spacing.sm,
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 5,
    gap: 8,
  },
  userBubbleRow: {
    justifyContent: 'flex-end',
  },
  assistantBubbleRow: {
    justifyContent: 'flex-start',
  },
  assistantAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  bubble: {
    maxWidth: '83%',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 3,
    borderRadius: BorderRadius.lg,
  },
  userBubble: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  failedUserBubble: {
    opacity: 0.85,
  },
  assistantBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 21,
  },
  userBubbleText: {
    color: '#FFFFFF',
  },
  assistantBubbleText: {
    color: Colors.textPrimary,
  },
  bubbleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  bubbleTime: {
    fontSize: 10,
  },
  userBubbleTime: {
    color: 'rgba(255,255,255,0.82)',
  },
  assistantBubbleTime: {
    color: Colors.textTertiary,
  },
  userStatusTag: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '600',
  },
  typingBubble: {
    paddingVertical: Spacing.sm + 2,
  },
  typingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typingText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  typingSubtext: {
    fontSize: 11,
    lineHeight: 16,
    color: Colors.textTertiary,
    marginTop: 5,
  },
  slowNoticeText: {
    fontSize: 11,
    lineHeight: 16,
    color: Colors.textSecondary,
    marginTop: 6,
  },
  healthConsentNotice: {
    backgroundColor: Colors.primaryLight,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.secondaryDark,
  },
  noticeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  noticeTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  noticeDesc: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  noticeActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: 7,
    borderRadius: BorderRadius.round,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  noticeActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  errorBanner: {
    backgroundColor: Colors.heartLight,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: '#F5B7B1',
    gap: Spacing.sm,
  },
  errorHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  errorActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: BorderRadius.round,
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  discardTurnBtn: {
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: 7,
    borderRadius: BorderRadius.round,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  discardTurnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  bottomSpacer: {
    height: 12,
  },
  inputBarWrap: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 3,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 108,
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  textInputDisabled: {
    opacity: 0.6,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: Colors.border,
  },
  charCounter: {
    fontSize: 10,
    color: Colors.textTertiary,
    alignSelf: 'flex-end',
    marginTop: 3,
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
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    marginBottom: Spacing.md,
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
  closeBtn: {
    padding: 4,
  },
  newConvButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primaryLight,
    paddingVertical: Spacing.sm + 3,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  newConvButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  convScroll: {
    marginBottom: Spacing.xs,
  },
  convEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: 8,
  },
  convEmptyText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  convItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.xs + 2,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs,
    paddingVertical: Spacing.sm + 2,
  },
  convItemActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  convMainTouch: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  convTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  convTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  convTitleActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  activeTag: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  activeTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.primary,
  },
  convTime: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  deleteConvBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreConvBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
  },
  loadMoreConvText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
});
