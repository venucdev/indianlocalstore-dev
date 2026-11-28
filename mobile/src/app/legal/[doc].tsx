import { LEGAL_DOCUMENTS, LEGAL_DRAFT_NOTICE, LEGAL_IS_DRAFT } from "@ils/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

import { Screen } from "~/components/Screen";
import { radius, space } from "~/theme/spacing";

/** The privacy policy or the terms of use, from the same text the website shows. */
export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const router = useRouter();
  const theme = useTheme();

  const document = doc === "terms" ? LEGAL_DOCUMENTS.terms : LEGAL_DOCUMENTS.privacy;
  const other = document.slug === "privacy" ? LEGAL_DOCUMENTS.terms : LEGAL_DOCUMENTS.privacy;

  return (
    <Screen topInset={false}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: document.title,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.colors.background },
          headerTintColor: theme.colors.onSurface,
        }}
      />

      <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
        {document.summary}
      </Text>

      {LEGAL_IS_DRAFT && (
        <View style={[styles.draft, { backgroundColor: theme.colors.tertiaryContainer }]}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onTertiaryContainer }}>
            {LEGAL_DRAFT_NOTICE}
          </Text>
        </View>
      )}

      {document.sections.map((section) => (
        <View key={section.heading} style={styles.section}>
          <Text variant="titleMedium" style={styles.heading}>
            {section.heading}
          </Text>
          {section.paragraphs?.map((text) => (
            <Text
              key={text}
              variant="bodyMedium"
              style={[styles.text, { color: theme.colors.onSurfaceVariant }]}
            >
              {text}
            </Text>
          ))}
          {section.items?.map((text) => (
            <View key={text} style={styles.item}>
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                {"•"}
              </Text>
              <Text
                variant="bodyMedium"
                style={[styles.text, styles.itemText, { color: theme.colors.onSurfaceVariant }]}
              >
                {text}
              </Text>
            </View>
          ))}
        </View>
      ))}

      <Button
        mode="outlined"
        onPress={() => router.replace({ pathname: "/legal/[doc]", params: { doc: other.slug } })}
      >
        {`Also read: ${other.title}`}
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  draft: { padding: space[4], borderRadius: radius.large },
  section: { gap: space[2] },
  heading: { fontWeight: "700" },
  text: { lineHeight: 22 },
  item: { flexDirection: "row", gap: space[2] },
  itemText: { flex: 1 },
});
