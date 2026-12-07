import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { parseChatMarkdown, type ChatInline } from '@/utils/chatMarkdown';

const Inline = ({ tokens }: { tokens: ChatInline[] }) => <Text style={styles.text}>
  {tokens.map((token, index) => <Text key={`${index}-${token.text}`} style={
    token.type === 'bold' ? styles.bold : token.type === 'code' ? styles.code : undefined
  }>{token.text}</Text>)}
</Text>;

export function ChatMarkdown({ content }: { content: string }) {
  return <View style={styles.root}>{parseChatMarkdown(content).map((block, blockIndex) => {
    if (block.type === 'heading') return <View key={blockIndex} style={styles.headingWrap}>
      <Text style={[styles.heading, block.level === 1 && styles.headingLarge]}>
        {block.lines[0].map((token, index) => <Text key={index} style={token.type === 'code' ? styles.code : undefined}>{token.text}</Text>)}
      </Text>
    </View>;
    if (block.type === 'unordered-list' || block.type === 'ordered-list') return <View key={blockIndex} style={styles.block}>
      {block.lines.map((tokens, index) => <View key={index} style={styles.listRow}>
        <Text style={styles.marker}>{block.type === 'ordered-list' ? `${index + 1}.` : '•'}</Text>
        <View style={styles.listContent}><Inline tokens={tokens} /></View>
      </View>)}
    </View>;
    if (block.type === 'blockquote') return <View key={blockIndex} style={styles.quote}>
      {block.lines.map((tokens, index) => <Inline key={index} tokens={tokens} />)}
    </View>;
    if (block.type === 'table') return <View key={blockIndex} style={styles.table}>
      {block.lines.map((tokens, index) => <View key={index} style={[styles.tableRow, index === 0 && styles.tableHeader]}>
        <Inline tokens={tokens} />
      </View>)}
    </View>;
    return <View key={blockIndex} style={styles.block}>
      {block.lines.map((tokens, index) => <Inline key={index} tokens={tokens} />)}
    </View>;
  })}</View>;
}

const styles = StyleSheet.create({
  root: { gap: Spacing.sm },
  block: { gap: 4 },
  text: { color: Colors.textPrimary, fontSize: 14, lineHeight: 21 },
  bold: { fontWeight: '700', color: Colors.textPrimary },
  code: { fontFamily: 'monospace', fontSize: 13, color: Colors.primaryDark, backgroundColor: Colors.primaryLight },
  headingWrap: { marginTop: 2 },
  heading: { color: Colors.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  headingLarge: { fontSize: 17, lineHeight: 23 },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  marker: { width: 20, color: Colors.primaryDark, fontSize: 14, lineHeight: 21, fontWeight: '700', textAlign: 'right' },
  listContent: { flex: 1 },
  quote: { gap: 4, borderLeftWidth: 3, borderLeftColor: Colors.primary, paddingLeft: Spacing.sm, paddingVertical: 4 },
  table: { borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.sm, overflow: 'hidden' },
  tableRow: { paddingHorizontal: Spacing.sm, paddingVertical: 6, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  tableHeader: { borderTopWidth: 0, backgroundColor: Colors.primaryLight },
});
