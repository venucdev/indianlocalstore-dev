import { Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { Screen } from "~/components/Screen";

interface ComingNextProps {
  title: string;
  icon: string;
  body: string;
}

export function ComingNext({ title, icon, body }: ComingNextProps) {
  const theme = useTheme();

  return (
    <Screen>
      <Text variant="headlineSmall" style={{ fontWeight: "700" }}>
        {title}
      </Text>
      <EmptyState icon={icon} title="Coming next" body={body} />
      <Text
        variant="labelMedium"
        style={{ color: theme.colors.onSurfaceVariant, textAlign: "center" }}
      >
        The web app already has this.
      </Text>
    </Screen>
  );
}
