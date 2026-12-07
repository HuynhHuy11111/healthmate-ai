import React, { useState } from 'react';
import { View, Text, Image, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Colors } from '@/theme/colors';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  uri?: string;
  name?: string;
  size?: AvatarSize;
  streak?: number;
  style?: StyleProp<ViewStyle>;
}

const sizeMap = {
  sm: 36,
  md: 46,
  lg: 64,
  xl: 88,
};

export const Avatar: React.FC<AvatarProps> = ({
  uri,
  name = 'U',
  size = 'md',
  streak,
  style,
}) => {
  const [imageError, setImageError] = useState(false);
  const dimension = sizeMap[size];

  const getInitials = (fullName: string): string => {
    const parts = fullName.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  return (
    <View style={[{ width: dimension, height: dimension }, styles.container, style]}>
      {uri && !imageError ? (
        <Image
          source={{ uri }}
          style={[
            styles.image,
            {
              width: dimension,
              height: dimension,
              borderRadius: dimension / 2,
            },
          ]}
          onError={() => setImageError(true)}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            {
              width: dimension,
              height: dimension,
              borderRadius: dimension / 2,
            },
          ]}>
          <Text
            style={[
              styles.initials,
              { fontSize: Math.max(12, Math.floor(dimension * 0.38)) },
            ]}>
            {getInitials(name)}
          </Text>
        </View>
      )}

      {streak !== undefined && (
        <View style={styles.streakBadge}>
          <Text style={styles.streakText}>🔥{streak}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    borderWidth: 2,
    borderColor: Colors.secondary,
  },
  fallback: {
    backgroundColor: Colors.secondary,
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  streakBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    elevation: 2,
  },
  streakText: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.warning,
  },
});

