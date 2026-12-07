import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { activityCatalog, activityGroups, activityGroupEstimates, activityIntensities, searchActivities,
  normalizeActivityName, type ActivityGroup, type ActivityIntensity } from '@/data/activityCatalog';
import type { ActivityRecord } from '@/types/activity';

export type ActivityDraft = {
  sportId: string | null;
  intensity: ActivityIntensity;
  custom: boolean;
  title: string;
  group?: ActivityGroup;
  distance: boolean;
};

export const initialActivityDraft: ActivityDraft = {
  sportId: null, intensity: 1, custom: false, title: '', distance: false,
};

const groupIcons = {
  cardio: 'pulse-outline', martial: 'shield-outline', team: 'people-outline',
  individual: 'tennisball-outline', gym: 'barbell-outline', mobility: 'body-outline',
} as const;
const groups = Object.keys(activityGroups) as ActivityGroup[];

export function ActivityCatalogPicker({ draft, change, disabled, recent }: {
  draft: ActivityDraft;
  change: (draft: ActivityDraft) => void;
  disabled: boolean;
  recent: Pick<ActivityRecord, 'title' | 'category' | 'distanceKm'>[];
}) {
  const [query, setQuery] = useState('');
  const [showCatalog, setShowCatalog] = useState(!draft.sportId);
  const selected = activityCatalog.find((item) => item.id === draft.sportId);
  const choose = (sport: (typeof activityCatalog)[number]) => {
    change({ ...draft, sportId: sport.id, distance: sport.distance });
    setShowCatalog(false);
    setQuery('');
  };
  const chooseRecent = (record: (typeof recent)[number]) => {
    const name = normalizeActivityName(record.title);
    const known = activityCatalog.find((item) => normalizeActivityName(item.name) === name);
    if (known) choose(known);
    else {
      const matchingGroups = groups.filter((group) => activityGroupEstimates[group].category === record.category);
      change({ ...initialActivityDraft, custom: true, title: record.title,
        group: matchingGroups.length === 1 ? matchingGroups[0] : undefined, distance: record.distanceKm !== undefined });
      setShowCatalog(false);
      setQuery('');
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.choices}>
        <Button title="Danh mục" size="sm" variant={draft.custom ? 'outline' : 'primary'} disabled={disabled}
          onPress={() => {
            change(initialActivityDraft);
            setShowCatalog(true);
            setQuery('');
          }} />
        <Button title="Tự nhập môn" size="sm" variant={draft.custom ? 'primary' : 'outline'} disabled={disabled}
          onPress={() => {
            change({ ...initialActivityDraft, custom: true });
            setShowCatalog(false);
            setQuery('');
          }} />
      </View>
      {draft.custom && <>
        <Input label="Tên hoạt động" maxLength={120} value={draft.title} editable={!disabled}
          onChangeText={(title) => change({ ...draft, title })} />
        <Text style={styles.label}>Nhóm vận động gần nhất</Text>
        <View style={styles.choices}>
          {groups.map((group) => <Button key={group} title={activityGroups[group]} size="sm"
            variant={draft.group === group ? 'primary' : 'outline'} disabled={disabled} onPress={() => {
              change({ ...draft, group });
            }} />)}
        </View>
        <Button title={draft.distance ? 'Có ghi quãng đường' : 'Không ghi quãng đường'} size="sm"
          variant="outline" disabled={disabled} onPress={() => change({ ...draft, distance: !draft.distance })} />
      </>}
      {selected && <View style={styles.selection}>
        <Text style={styles.label}>{selected.name}</Text>
        <Button title={showCatalog ? 'Đóng danh mục' : 'Đổi môn'} size="sm"
          variant="outline" disabled={disabled} onPress={() => setShowCatalog(!showCatalog)} />
      </View>}
      {showCatalog && !draft.custom && !disabled && <>
        <Input label="Tìm môn thể thao"
          placeholder="Ví dụ: muay thai, cau long" value={query} onChangeText={setQuery} />
        {!draft.custom && !query.trim() && recent.length > 0 && <View style={styles.section}>
          <Text style={styles.label}>Đã ghi nhận</Text>
          <View style={styles.choices}>
            {recent.map((record) => <Button key={record.title} title={record.title} size="sm"
              variant="outline" onPress={() => chooseRecent(record)} />)}
          </View>
        </View>}
        {groups.map((group) => {
          const items = searchActivities(query, group);
          if (!items.length) return null;
          return <View key={group} style={styles.section}>
            <Text style={styles.label}>{activityGroups[group]}</Text>
            <View style={styles.choices}>
              {items.map((sport) => <TouchableOpacity key={sport.id} accessibilityRole="button"
                accessibilityState={{ selected: selected?.id === sport.id }}
                style={styles.item} onPress={() => choose(sport)}>
                <Ionicons name={groupIcons[group]} size={16} color={Colors.primaryDark} />
                <Text style={styles.itemText}>{sport.name}</Text>
              </TouchableOpacity>)}
            </View>
          </View>;
        })}
        {searchActivities(query).length === 0 &&
          <Text style={styles.itemText}>Không tìm thấy môn phù hợp.</Text>}
      </>}
      {(selected || draft.custom) && <>
        <Text style={styles.label}>Cường độ vận động</Text>
        <View style={styles.choices}>
          {activityIntensities.map((label, index) => (
            <Button key={label} title={label} size="sm"
              variant={draft.intensity === index ? 'primary' : 'outline'} disabled={disabled}
              onPress={() => change({ ...draft, intensity: index as ActivityIntensity })} />
          ))}
        </View>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  selection: { gap: Spacing.xs, alignItems: 'flex-start', backgroundColor: Colors.primaryLight,
    padding: Spacing.sm, borderRadius: BorderRadius.md },
  label: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, maxWidth: '100%',
    borderRadius: BorderRadius.md, padding: Spacing.sm, backgroundColor: Colors.cardSubtle },
  itemText: { flexShrink: 1, fontSize: 13, color: Colors.textSecondary },
});
