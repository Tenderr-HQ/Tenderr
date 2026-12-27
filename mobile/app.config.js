// Provider configuration is public build metadata. No client secrets belong here.
module.exports = ({ config }) => {
  const ios = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const scheme = ios?.endsWith(".apps.googleusercontent.com")
    ? "com.googleusercontent.apps." + ios.split(".")[0]
    : null;
  return {
    ...config,
    ios: { ...config.ios, usesAppleSignIn: true },
    plugins: [
      ...config.plugins,
      ...(scheme
        ? [
            [
              "@react-native-google-signin/google-signin",
              { iosUrlScheme: scheme },
            ],
          ]
        : []),
    ],
  };
};
