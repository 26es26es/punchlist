import type { Item } from './item'
import type { Punchlist, Section } from './list'

const MARK_COLORS: Record<string, string> = { 'Came back': 'warning', Done: 'success' }

export function drawPanel({ Box, Text }: Record<string, any>, list: Punchlist, isTerminal: boolean) {
  const drawItem = (section: Section, item: Item) => (
    <Box gap="sm" flexWrap="nowrap" key={`row${item.id}`}>
      <Box width={2} flexShrink={0}>
        <Text color={item.isUnproven ? 'warning' : MARK_COLORS[section.title]}>{section.markOf(item)}</Text>
      </Box>
      <Box flexGrow={1} flexShrink={1} flexDirection="column">
        <Text dimColor={item.isDone}>{item.data.title}</Text>
        <Text dimColor size="caption" maxLines={3}>
          {item.data.topic}
          {item.flag && <Text color="warning"> · {item.flag}</Text>}
          {item.note && ` · ${item.note}`}
        </Text>
      </Box>
    </Box>
  )
  const drawSection = (section: Section) => (
    <Box flexDirection="column" gap={isTerminal ? 0 : 0.5} key={section.title}>
      <Text weight="semibold">{section.title}</Text>
      {section.shown.map(item => drawItem(section, item))}
      {section.more && <Text dimColor size="caption">{section.more}</Text>}
    </Box>
  )
  return (
    <Box flexDirection="column" gap="md">
      <Text dimColor>{list.summary()}</Text>
      {list.sections().map(drawSection)}
    </Box>
  )
}
