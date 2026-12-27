import { useEffect, useState, useRef } from "react";
import { Platform, View } from "react-native";
import Constants from "expo-constants";
import * as Apple from "expo-apple-authentication";
import { session } from "@/auth/native";
import { Action } from "./Kit";
import { errorText, useToast } from "@/providers/Feedback";
import { baseURL } from "@/config";

export default function Providers() {
  const toast = useToast();
  const [apple, setApple] = useState(false);
  const lock = useRef(false);
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const nativeBuild = Constants.executionEnvironment !== "storeClient";
  useEffect(() => {
    if (nativeBuild && Platform.OS === "ios")
      void Apple.isAvailableAsync()
        .then(setApple)
        .catch(() => undefined);
  }, [nativeBuild]);
  async function signIn(provider: "google" | "apple") {
    if (lock.current) return;
    lock.current = true;
    try {
      let id_token: string | null;
      if (provider === "google") {
        const { GoogleSignin } = await import(
          "@react-native-google-signin/google-signin"
        );
        GoogleSignin.configure({ webClientId, iosClientId });
        if (Platform.OS === "android") await GoogleSignin.hasPlayServices();
        if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
        const result = await GoogleSignin.signIn();
        if (result.type !== "success") return;
        id_token = result.data.idToken;
      } else {
        const result = await Apple.signInAsync({
          requestedScopes: [
            Apple.AppleAuthenticationScope.EMAIL,
            Apple.AppleAuthenticationScope.FULL_NAME,
          ],
        });
        id_token = result.identityToken;
      }
      if (!id_token)
        return toast("The provider could not verify your identity.");
      await session.signIn("oauth", { provider, id_token });
      if (session.snapshot().status === "ready")
        toast("Signed in successfully.");
    } catch (error) {
      if ((error as { code?: string })?.code !== "ERR_REQUEST_CANCELED")
        toast(errorText(error));
    } finally {
      lock.current = false;
    }
  }
  if (!baseURL || !nativeBuild) return null;
  return (
    <View style={{ gap: 10 }}>
      {webClientId && (Platform.OS === "android" || iosClientId) ? (
        <Action
          secondary
          label="Continue with Google"
          onPress={() => signIn("google")}
        />
      ) : null}
      {apple && (
        <Apple.AppleAuthenticationButton
          buttonType={Apple.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={12}
          style={{ height: 50, width: "100%" }}
          onPress={() => void signIn("apple")}
        />
      )}
    </View>
  );
}
