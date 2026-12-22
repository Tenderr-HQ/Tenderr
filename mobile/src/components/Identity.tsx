import { View, Text, Platform } from "react-native";
import { Image } from "expo-image";
import BadgeCheck from "lucide-react-native/icons/badge-check";
import Svg, { Circle, G, Path } from "react-native-svg";
import type { AuthorInfo } from "@/api/types";
import { publicName } from "@/utils/identity";
import { useStandingWith } from "@/providers/Viewer";
import { font, useTheme } from "@/theme";

export function UnityBadge({ size = 16 }: { size?: 14 | 16 | 24 }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      accessible={Platform.OS === "web" ? undefined : true}
      accessibilityLabel="You stand with this person"
    >
      <Path d="M32 3 L57 13 V31 Q57 48 32 61 Q7 48 7 31 V13Z" fill="#9333EA" />
      <G fill="none" stroke="white" strokeWidth="5" strokeLinecap="round">
        <Circle cx="25" cy="22" r="6" fill="white" stroke="none" />
        <Circle cx="40" cy="22" r="6" fill="white" stroke="none" />
        <Path d="M16 43 V35 Q16 29 25 29 L32 35 L40 29 Q48 29 48 35 V43" />
      </G>
    </Svg>
  );
}
export function Identity({
  author,
  anonymous = false,
  compact = false,
}: {
  author: AuthorInfo;
  anonymous?: boolean;
  compact?: boolean;
}) {
  const c = useTheme();
  const name = publicName(author, anonymous);
  const active = useStandingWith(name);
  const masked = anonymous || author.type === "anonymous";
  const size = compact ? 14 : 16;
  return (
    <View className="flex-row items-center gap-1" style={{ flexShrink: 1 }}>
      {masked ? (
        <Image
          source={require("../../assets/anonymous-avatar.png")}
          style={{ width: 32, height: 32, borderRadius: 16 }}
        />
      ) : name && author.avatar_url?.startsWith("https://") ? (
        <Image
          cachePolicy="memory"
          recyclingKey={name}
          source={author.avatar_url}
          style={{ width: 32, height: 32, borderRadius: 16 }}
        />
      ) : (
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: c.elevated,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: c.accent }}>
            {name ? author.display.charAt(0).toUpperCase() : "?"}
          </Text>
        </View>
      )}
      <Text
        numberOfLines={1}
        style={{ color: c.text, fontFamily: font.medium, flexShrink: 1 }}
      >
        {masked
          ? "Anonymous"
          : name
            ? author.display
            : author.type === "system"
              ? "Ornder"
              : "Private user"}
      </Text>
      {name && author.is_verified_admin && (
        <BadgeCheck
          accessible={Platform.OS === "web" ? undefined : true}
          accessibilityLabel="Verified account"
          size={size}
          fill="#a855f7"
          color="white"
        />
      )}
      {active && <UnityBadge size={size} />}
    </View>
  );
}
