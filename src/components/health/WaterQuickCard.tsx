import React, { useRef, useState, useEffect, useLayoutEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  PanResponder,
  GestureResponderEvent,
  PanResponderGestureState,
  LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { formatMilliliters } from '@/utils/formatters';
import { formatNutritionWater } from '@/utils/nutritionDisplay';
import { ProgressBar } from '@/components/ui/ProgressBar';

interface WaterQuickCardProps {
  consumedMl: number;
  targetMl: number;
  onAddWater?: (ml: number) => void;
  onSetWater?: (ml: number) => void;
  selectedTotalMl?: number;
}

const MIN_WATER_ML = 500;
const MAX_WATER_ML = 4000;
const STEP_ML = 50;

export const WaterQuickCard: React.FC<WaterQuickCardProps> = ({
  consumedMl,
  targetMl,
  onAddWater,
  onSetWater,
  selectedTotalMl,
}) => {
  const totalMode = selectedTotalMl !== undefined;
  const minMl = totalMode ? 0 : MIN_WATER_ML;
  const maxMl = totalMode ? targetMl : MAX_WATER_ML;
  const sliderValue = totalMode ? Math.min(maxMl, Math.max(0, selectedTotalMl)) : consumedMl;
  const stepMl = STEP_ML;
  const gestureConfig = useRef({ minMl, maxMl, stepMl, onSetWater });
  useLayoutEffect(() => {
    gestureConfig.current = { minMl, maxMl, stepMl, onSetWater };
  }, [minMl, maxMl, stepMl, onSetWater]);
  const [sliderWidth, setSliderWidth] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragValue, setDragValue] = useState<number>(sliderValue);

  // Lưu giá trị khởi tạo khi bắt đầu chạm để tính delta dx
  const startMlRef = useRef<number>(consumedMl);
  const sliderWidthRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isDraggingRef.current) {
      setDragValue(sliderValue);
    }
  }, [sliderValue]);

  const percent = targetMl > 0 ? Math.min(100, Math.round((consumedMl / targetMl) * 100)) : 0;

  const rawDisplayValue = isDragging ? dragValue : sliderValue;
  const clampedDisplay = Math.min(Math.max(rawDisplayValue, minMl), maxMl);
  const displayValue = totalMode ? clampedDisplay : rawDisplayValue;
  const sliderRatio = maxMl > minMl ? (clampedDisplay - minMl) / (maxMl - minMl) : 0;

  // Tính lượng ml từ tọa độ chạm x (Tap trực tiếp)
  const calculateMlFromTap = (touchX: number): number => {
    const { minMl, maxMl, stepMl } = gestureConfig.current;
    const width = sliderWidthRef.current;
    if (width <= 0) return minMl;
    const clampedX = Math.min(Math.max(touchX, 0), width);
    const ratio = clampedX / width;
    if (ratio === 1) return maxMl;
    const rawMl = minMl + ratio * (maxMl - minMl);
    const rounded = Math.round(rawMl / stepMl) * stepMl;
    return Math.min(Math.max(rounded, minMl), maxMl);
  };

  // Tính lượng ml từ độ dời dx khi kéo (Drag gesture)
  const calculateMlFromDrag = (dx: number): number => {
    const { minMl, maxMl, stepMl } = gestureConfig.current;
    const width = sliderWidthRef.current;
    if (width <= 0) return startMlRef.current;
    const deltaMl = (dx / width) * (maxMl - minMl);
    const rawMl = startMlRef.current + deltaMl;
    const rounded = Math.round(rawMl / stepMl) * stepMl;
    return rawMl >= maxMl ? maxMl : Math.min(Math.max(rounded, minMl), maxMl);
  };

  const panResponder = useMemo(
    // eslint-disable-next-line react-hooks/refs -- Ref reads occur only inside native gesture callbacks after render.
    () => PanResponder.create({
      // Cho phép bắt cử chỉ ngay lập tức khi chạm vào thanh trượt
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,

      // CỰC KỲ QUAN TRỌNG: Ngăn ScrollView mẹ cướp quyền cử chỉ khi kéo ngang!
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,

      onPanResponderGrant: (evt: GestureResponderEvent) => {
        isDraggingRef.current = true;
        setIsDragging(true);

        // Chạm vào đâu thì dịch chuyển ngay đến vị trí đó
        const tapMl = calculateMlFromTap(evt.nativeEvent.locationX);
        startMlRef.current = tapMl;
        setDragValue(tapMl);
        gestureConfig.current.onSetWater?.(tapMl);
      },

      onPanResponderMove: (_evt: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        const newMl = calculateMlFromDrag(gestureState.dx);
        setDragValue(newMl);
        gestureConfig.current.onSetWater?.(newMl);
      },

      onPanResponderRelease: () => {
        isDraggingRef.current = false;
        setIsDragging(false);
      },

      onPanResponderTerminate: () => {
        isDraggingRef.current = false;
        setIsDragging(false);
      },
    }),
    [],
  );

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setSliderWidth(w);
    sliderWidthRef.current = w;
  };

  const handleDecrease = (amount: number) => {
    if (onSetWater) {
      onSetWater(Math.max(0, sliderValue - amount));
    } else {
      onAddWater?.(-amount);
    }
  };

  const handleIncrease = (amount: number) => {
    if (onSetWater) {
      onSetWater(Math.min(totalMode ? maxMl : 5000, sliderValue + amount));
    } else {
      onAddWater?.(amount);
    }
  };

  return (
    <View style={[styles.container, Shadows.card]}>
      {/* Top Header */}
      <View style={styles.topRow}>
        <View style={styles.titleGroup}>
          <View style={styles.iconCircle}>
            <Ionicons name="water" size={18} color={Colors.water} />
          </View>
          <View>
            <Text style={styles.title}>Nước uống trong ngày</Text>
            <Text style={styles.amount}>
              {totalMode
                ? `${formatNutritionWater(Math.min(consumedMl, targetMl))} / ${formatNutritionWater(targetMl)}`
                : `${formatMilliliters(displayValue)} / ${formatMilliliters(targetMl)}`}
            </Text>
          </View>
        </View>

        <View style={styles.percentBadge}>
          <Text style={styles.percentText}>{percent}%</Text>
        </View>
      </View>
      {totalMode && <ProgressBar progress={percent} color={Colors.water} height={4} />}

      {/* Interactive Water Slider Track (500ml - 4000ml) */}
      <View style={styles.sliderSection}>
        <View style={styles.sliderHeaderRow}>
          <Text style={styles.sliderInstruction}>
            Chạm hoặc kéo thanh để chỉnh ({minMl} - {maxMl} ml):
          </Text>
          {!totalMode && <View style={[styles.activePill, isDragging && styles.activePillDragging]}>
            <Text style={styles.activePillText}>{displayValue} ml</Text>
          </View>}
        </View>

        {/* Touch Slider Container */}
        <View
          style={styles.touchArea}
          onLayout={handleTrackLayout}
          {...panResponder.panHandlers}>
          {/* Thanh rãnh nền (pointerEvents="none" để không cướp event của touchArea) */}
          <View style={styles.trackBackground} pointerEvents="none">
            {/* Đoạn đã uống */}
            <View
              style={[
                styles.trackFilled,
                { width: `${Math.round(sliderRatio * 100)}%` },
              ]}
              pointerEvents="none"
            />
          </View>

          {/* Nút tròn kéo Knob (pointerEvents="none" để touch luôn chuẩn trên touchArea) */}
          {sliderWidth > 0 && (
            <View
              style={[
                styles.knob,
                {
                  left: Math.max(
                    0,
                    Math.min(sliderRatio * (sliderWidth - 28), sliderWidth - 28)
                  ),
                },
                isDragging && styles.knobActive,
              ]}
              pointerEvents="none">
              <View style={styles.knobInnerDot} />
            </View>
          )}
        </View>

        {/* Mốc ml cố định */}
        {totalMode ? (
          <View style={[styles.activePill, isDragging && styles.activePillDragging]}>
            <Text style={styles.activePillText}>{formatNutritionWater(displayValue)}</Text>
            {displayValue >= maxMl && maxMl > 0 && (
              <Text style={styles.activePillText}>Đã đạt mục tiêu nước hôm nay!</Text>
            )}
          </View>
        ) : <View style={styles.milestonesRow}>
          <TouchableOpacity activeOpacity={0.6} onPress={() => onSetWater && onSetWater(500)}>
            <Text style={styles.milestoneText}>500 ml</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.6} onPress={() => onSetWater && onSetWater(2000)}>
            <Text style={styles.milestoneText}>2.0 L</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.6} onPress={() => onSetWater && onSetWater(4000)}>
            <Text style={styles.milestoneText}>4.0 L</Text>
          </TouchableOpacity>
        </View>}
      </View>

      {/* Nút bấm nhanh Tăng / Giảm: Đúng 2 nút -100 ml và +100 ml theo yêu cầu */}
      <View style={styles.buttonsRow}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => handleDecrease(100)}
          style={[styles.quickBtn, styles.decreaseBtn]}>
          <Text style={[styles.quickBtnText, styles.decreaseBtnText]}>- 100 ml</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => handleIncrease(100)}
          style={[styles.quickBtn, styles.increaseBtn]}>
          <Text style={[styles.quickBtnText, styles.increaseBtnText]}>+ 100 ml</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md + 2,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.waterLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  amount: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  percentBadge: {
    backgroundColor: Colors.waterLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.round,
  },
  percentText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.water,
  },
  sliderSection: {
    marginVertical: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  sliderHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  sliderInstruction: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  activePill: {
    backgroundColor: Colors.waterLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.round,
    borderWidth: 1,
    borderColor: Colors.secondaryDark,
  },
  activePillDragging: {
    backgroundColor: Colors.water,
    borderColor: Colors.water,
  },
  activePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.water,
  },
  touchArea: {
    height: 44, // Tăng chiều cao vùng chạm để ngón tay dễ bấm và kéo trên màn hình cảm ứng
    justifyContent: 'center',
    position: 'relative',
  },
  trackBackground: {
    height: 12,
    backgroundColor: '#EBF5FB',
    borderRadius: 6,
    overflow: 'hidden',
    width: '100%',
  },
  trackFilled: {
    height: '100%',
    backgroundColor: Colors.water,
    borderRadius: 6,
  },
  knob: {
    position: 'absolute',
    top: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: Colors.water,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.elevated,
  },
  knobActive: {
    transform: [{ scale: 1.25 }],
    borderColor: '#1B4F72',
    backgroundColor: '#EBF5FB',
  },
  knobInnerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.water,
  },
  milestonesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginTop: 2,
  },
  milestoneText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    paddingVertical: 2,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm + 2,
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  decreaseBtn: {
    backgroundColor: '#FEF5EE',
    borderColor: '#FADBD8',
  },
  decreaseBtnText: {
    color: '#D35400',
  },
  increaseBtn: {
    backgroundColor: Colors.waterLight,
    borderColor: Colors.secondaryDark,
  },
  increaseBtnText: {
    color: Colors.water,
  },
  quickBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
