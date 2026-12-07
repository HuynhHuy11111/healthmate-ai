import React from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';

interface CheckboxProps {
  checked: boolean;
  onToggle: () => void;
  label?: React.ReactNode;
  error?: string;
  style?: StyleProp<ViewStyle>;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onToggle,
  label,
  error,
  style,
}) => {
  return (
    <View style={[styles.wrapper, style]}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onToggle}
        style={styles.touchable}>
        <View
          style={[
            styles.checkboxBox,
            checked ? styles.checkboxChecked : styles.checkboxUnchecked,
            !!error && styles.checkboxError,
          ]}>
          {checked && (
            <Ionicons name="checkmark" size={14} color="#FFFFFF" />
          )}
        </View>

        {typeof label === 'string' ? (
          <Text style={styles.labelText}>{label}</Text>
        ) : (
          <View style={styles.labelContainer}>{label}</View>
        )}
      </TouchableOpacity>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginVertical: Spacing.xs,
  },
  touchable: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: BorderRadius.xs + 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  checkboxUnchecked: {
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  checkboxError: {
    borderColor: Colors.error,
  },
  labelText: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 18,
    flex: 1,
  },
  labelContainer: {
    flex: 1,
  },
  errorText: {
    fontSize: 12,
    color: Colors.error,
    marginTop: 4,
    marginLeft: 30,
  },
});

