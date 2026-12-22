import { StyleSheet, Text, View } from 'react-native';
import type { Block, InlinePart } from '../render/inlineMarkdown';
import { parseMarkdown } from '../render/inlineMarkdown';
import { fontFamily, fontSize, radius, space } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** Render a single inline-markdown part inside a Text node. */
function Part({ part }: { part: InlinePart }) {
  const { roles } = useTheme();
  if (part.type === 'code') {
    return (
      <Text style={[styles.code, { backgroundColor: roles.accentTint, color: roles.accent }]}>
        {part.text}
      </Text>
    );
  }
  if (part.type === 'bold') {
    return <Text style={styles.bold}>{part.text}</Text>;
  }
  if (part.type === 'italic') {
    return <Text style={styles.italic}>{part.text}</Text>;
  }
  return <Text>{part.text}</Text>;
}

/** Render a single block-level element. */
function BlockView({ block }: { block: Block }) {
  const { roles } = useTheme();
  if (block.type === 'paragraph') {
    return (
      <Text style={[styles.paragraph, { color: roles.text }]}>
        {block.parts.map((p, i) => <Part key={i} part={p} />)}
      </Text>
    );
  }
  if (block.type === 'list') {
    return (
      <View style={styles.list}>
        {block.items.map((parts, i) => (
          <View key={i} style={styles.listItem}>
            <Text style={[styles.bullet, { color: roles.textSoft }]}>{'â€¢'}</Text>
            <Text style={[styles.listText, { color: roles.text }]}>
              {parts.map((p, j) => <Part key={j} part={p} />)}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  if (block.type === 'codeblock') {
    return (
      <View style={[styles.codeblock, { backgroundColor: roles.surface, borderColor: roles.border }]}>
        <Text style={[styles.codeblockText, { color: roles.textSoft }]}>{block.text}</Text>
      </View>
    );
  }
  return null;
}

/** Renders a markdown string with inline formatting for use in review answer cards. */
export function InlineMarkdown({ md, style }: { md: string; style?: object }) {
  const blocks = parseMarkdown(md);
  return (
    <View style={style}>
      {blocks.map((block, i) => <BlockView key={i} block={block} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  paragraph: {
    fontSize: fontSize.base,
    lineHeight: 24,
  },
  bold: {
    fontFamily: fontFamily.bodySemibold,
  },
  italic: {
    fontStyle: 'italic',
  },
  code: {
    fontFamily: fontFamily.mono,
    fontSize: fontSize.sm,
    borderRadius: radius.sm,
    paddingHorizontal: 3,
  },
  list: {
    gap: space[1],
  },
  listItem: {
    flexDirection: 'row',
    gap: space[2],
  },
  bullet: {
    fontSize: fontSize.base,
    lineHeight: 24,
  },
  listText: {
    flex: 1,
    fontSize: fontSize.base,
    lineHeight: 24,
  },
  codeblock: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[3],
  },
  codeblockText: {
    fontFamily: fontFamily.mono,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
});

