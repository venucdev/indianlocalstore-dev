import { Button } from "react-native-paper";

import { EmptyState } from "./EmptyState";

/** Shown in place of a list that couldn't be loaded. */
export function QueryError({ onRetry, what }: { onRetry: () => void; what: string }) {
  return (
    <EmptyState
      icon="wifi-off"
      title={`We couldn't load ${what}`}
      body="Check your connection and try again."
      action={
        <Button mode="contained-tonal" onPress={onRetry}>
          Try again
        </Button>
      }
    />
  );
}
