import { View, Text } from "react-native";
import { List } from "@/feed/List";
import { RelativeTimestamp } from "@/components/RelativeTimestamp";
import type { NotificationDto } from "@/api/types";
import { useTheme } from "@/theme";
export default function Notifications() {
  const c = useTheme();
  return (
    <List<NotificationDto>
      path="notifications/"
      empty="No notifications yet."
      render={(row) => (
        <View
          style={{
            padding: 16,
            backgroundColor: c.surface,
            marginBottom: 8,
            borderRadius: 12,
          }}
        >
          <Text
            style={{
              color: c.text,
              fontWeight: row.is_read ? "400" : "700",
              textTransform: "capitalize",
            }}
          >
            {row.type} notification
          </Text>
          <RelativeTimestamp value={row.created_at} />
        </View>
      )}
    />
  );
}
