const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

const PROPERTIES = {
  "android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY": "true",
  "android.window.PROPERTY_CAMERA_COMPAT_ALLOW_FORCE_ROTATION": "false",
  "android.window.PROPERTY_CAMERA_COMPAT_ALLOW_REFRESH": "false",
  "android.window.PROPERTY_CAMERA_COMPAT_ALLOW_SIMULATE_REQUESTED_ORIENTATION": "false",
};

module.exports = function withWindowCompatProperties(config) {
  return withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const kept = (application.property ?? []).filter(
      (property) => !(property.$["android:name"] in PROPERTIES),
    );
    application.property = [
      ...kept,
      ...Object.entries(PROPERTIES).map(([name, value]) => ({
        $: { "android:name": name, "android:value": value },
      })),
    ];
    return mod;
  });
};
