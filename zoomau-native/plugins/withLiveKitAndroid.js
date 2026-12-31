/**
 * Local Expo Config Plugin (Pure JS — ZERO Kotlin/Gradle subproject compilation)
 *
 * Menggantikan @livekit/react-native-expo-plugin agar tidak memicu error
 * `:livekit-react-native-expo-plugin:compileDebugKotlin` ("Unresolved reference: webrtc" /
 * "Unresolved reference: WebRTCModuleOptions") akibat perbedaan namespace antara
 * com.oney.WebRTCModule dan io.livekit.reactnative.webrtc.
 *
 * Plugin ini secara otomatis mendeteksi namespace package Java/Kotlin yang
 * benar-benar terpasang di node_modules/@livekit/react-native-webrtc dan
 * node_modules/@livekit/react-native saat `npx expo prebuild --platform android`.
 */

const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withMainApplication,
} = require('expo/config-plugins');

function findClassPackageInDir(rootDir, targetFileName) {
  if (!fs.existsSync(rootDir)) return null;
  const stack = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.name === targetFileName) {
        try {
          const content = fs.readFileSync(fullPath, 'utf8');
          const match = content.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;?/m);
          if (match && match[1]) {
            return match[1].trim();
          }
        } catch {
          // ignore read error
        }
      }
    }
  }
  return null;
}

function detectWebRTCPackage(projectRoot) {
  const srcRoot = path.join(
    projectRoot,
    'node_modules',
    '@livekit',
    'react-native-webrtc',
    'android',
    'src',
    'main'
  );
  return (
    findClassPackageInDir(srcRoot, 'WebRTCModuleOptions.java') ||
    findClassPackageInDir(srcRoot, 'WebRTCModuleOptions.kt')
  );
}

function detectMediaProjectionService(projectRoot) {
  const srcRoot = path.join(
    projectRoot,
    'node_modules',
    '@livekit',
    'react-native-webrtc',
    'android',
    'src',
    'main'
  );
  const pkg =
    findClassPackageInDir(srcRoot, 'MediaProjectionService.java') ||
    findClassPackageInDir(srcRoot, 'MediaProjectionService.kt');
  return pkg ? `${pkg}.MediaProjectionService` : null;
}

function detectLiveKitPackages(projectRoot) {
  const srcRoot = path.join(
    projectRoot,
    'node_modules',
    '@livekit',
    'react-native',
    'android',
    'src',
    'main'
  );
  const liveKitPkg =
    findClassPackageInDir(srcRoot, 'LiveKitReactNative.kt') ||
    findClassPackageInDir(srcRoot, 'LiveKitReactNative.java');
  const audioTypePkg =
    findClassPackageInDir(srcRoot, 'AudioType.kt') ||
    findClassPackageInDir(srcRoot, 'AudioType.java');
  return { liveKitPkg, audioTypePkg };
}

function ensurePermission(manifest, permissionName) {
  if (!Array.isArray(manifest['uses-permission'])) {
    manifest['uses-permission'] = [];
  }
  const exists = manifest['uses-permission'].some(
    (item) => item?.$?.['android:name'] === permissionName
  );
  if (!exists) {
    manifest['uses-permission'].push({
      $: { 'android:name': permissionName },
    });
  }
}

function withLiveKitManifest(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const projectRoot = mod.modRequest.projectRoot;

    // Pastikan namespace xmlns:tools tersedia untuk tools:replace bila dibutuhkan
    manifest.$ = manifest.$ || {};
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }

    const requiredPermissions = [
      'android.permission.INTERNET',
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION',
      'android.permission.WAKE_LOCK',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.BLUETOOTH',
      'android.permission.BLUETOOTH_CONNECT',
    ];
    for (const perm of requiredPermissions) {
      ensurePermission(manifest, perm);
    }

    const app = manifest.application?.[0];
    const serviceClass = detectMediaProjectionService(projectRoot);
    if (app && serviceClass) {
      if (!Array.isArray(app.service)) {
        app.service = [];
      }
      const existing = app.service.find(
        (s) => s?.$?.['android:name'] === serviceClass
      );
      if (existing) {
        existing.$['android:foregroundServiceType'] = 'mediaProjection';
        existing.$['android:exported'] = 'false';
      } else {
        app.service.push({
          $: {
            'android:name': serviceClass,
            'android:enabled': 'true',
            'android:exported': 'false',
            'android:foregroundServiceType': 'mediaProjection',
            'tools:replace': 'android:foregroundServiceType',
          },
        });
      }
      console.log(`[withLiveKitAndroid] MediaProjectionService terdaftar: ${serviceClass}`);
    } else {
      console.log('[withLiveKitAndroid] MediaProjectionService tidak ditemukan di node_modules (dilewati).');
    }

    return mod;
  });
}

function addImportLine(contents, importLine) {
  if (contents.includes(importLine)) return contents;
  const packageMatch = contents.match(/^package\s+[^\r\n]+/m);
  if (packageMatch) {
    const insertPos = packageMatch.index + packageMatch[0].length;
    return (
      contents.slice(0, insertPos) +
      `\n\n${importLine}` +
      contents.slice(insertPos)
    );
  }
  return `${importLine}\n${contents}`;
}

function withLiveKitMainApplication(config) {
  return withMainApplication(config, (mod) => {
    const projectRoot = mod.modRequest.projectRoot;
    const isKotlin = mod.modResults.language === 'kt';
    let contents = mod.modResults.contents;

    const webrtcPkg = detectWebRTCPackage(projectRoot);
    const { liveKitPkg, audioTypePkg } = detectLiveKitPackages(projectRoot);

    const imports = [];
    const initLines = [];

    if (liveKitPkg && audioTypePkg) {
      imports.push(
        isKotlin
          ? `import ${liveKitPkg}.LiveKitReactNative`
          : `import ${liveKitPkg}.LiveKitReactNative;`
      );
      imports.push(
        isKotlin
          ? `import ${audioTypePkg}.AudioType`
          : `import ${audioTypePkg}.AudioType;`
      );
      initLines.push(
        isKotlin
          ? '    LiveKitReactNative.setup(this, AudioType.CommunicationAudioType())'
          : '    LiveKitReactNative.setup(this, new AudioType.CommunicationAudioType());'
      );
      console.log(`[withLiveKitAndroid] LiveKitReactNative terdeteksi: ${liveKitPkg}`);
    }

    if (webrtcPkg) {
      imports.push(
        isKotlin
          ? `import ${webrtcPkg}.WebRTCModuleOptions`
          : `import ${webrtcPkg}.WebRTCModuleOptions;`
      );
      initLines.push(
        isKotlin
          ? '    WebRTCModuleOptions.getInstance().enableMediaProjectionService = true'
          : '    WebRTCModuleOptions.getInstance().enableMediaProjectionService = true;'
      );
      console.log(`[withLiveKitAndroid] WebRTCModuleOptions terdeteksi: ${webrtcPkg}`);
    }

    if (initLines.length === 0) {
      console.log('[withLiveKitAndroid] Tidak ada class LiveKit/WebRTC yang perlu disuntikkan.');
      return mod;
    }

    for (const imp of imports) {
      contents = addImportLine(contents, imp);
    }

    const marker = '// ZoomAU LiveKit Native Setup';
    if (!contents.includes(marker)) {
      const superOnCreateRegex = /([ \t]*super\.onCreate\(\)[ \t]*;?)(\r?\n?)/;
      if (superOnCreateRegex.test(contents)) {
        const snippet = [
          '$1',
          `    ${marker}`,
          ...initLines,
          '',
        ].join('\n');
        contents = contents.replace(superOnCreateRegex, snippet);
      } else {
        console.warn('[withLiveKitAndroid] super.onCreate() tidak ditemukan di MainApplication.');
      }
    }

    mod.modResults.contents = contents;
    return mod;
  });
}

module.exports = function withLiveKitAndroid(config) {
  config = withLiveKitManifest(config);
  config = withLiveKitMainApplication(config);
  return config;
};
