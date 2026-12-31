/**
 * Local Expo Config Plugin (Pure JS — ZERO Kotlin/Gradle subproject compilation)
 *
 * Menggantikan @livekit/react-native-expo-plugin agar tidak memicu error
 * `:livekit-react-native-expo-plugin:compileDebugKotlin` akibat perbedaan namespace
 * antara com.oney.WebRTCModule dan io.livekit.reactnative.webrtc.
 *
 * Plugin ini memeriksa file sumber asli di node_modules saat
 * `npx expo prebuild --platform android` dan menyisipkan import/setup yang
 * 100% cocok, rapi per baris, dan aman untuk Kotlin maupun Java.
 */

const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

function findSourceFile(rootDir, targetFileName) {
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
            return {
              packageName: match[1].trim(),
              filePath: fullPath,
              content,
            };
          }
        } catch {
          // ignore read error
        }
      }
    }
  }
  return null;
}

function getWebRTCSrcRoot(projectRoot) {
  return path.join(
    projectRoot,
    'node_modules',
    '@livekit',
    'react-native-webrtc',
    'android',
    'src',
    'main'
  );
}

function getLiveKitSrcRoot(projectRoot) {
  return path.join(
    projectRoot,
    'node_modules',
    '@livekit',
    'react-native',
    'android',
    'src',
    'main'
  );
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
    const webrtcSrc = getWebRTCSrcRoot(projectRoot);
    const serviceInfo =
      findSourceFile(webrtcSrc, 'MediaProjectionService.java') ||
      findSourceFile(webrtcSrc, 'MediaProjectionService.kt');

    if (app && serviceInfo) {
      const serviceClass = `${serviceInfo.packageName}.MediaProjectionService`;
      if (!Array.isArray(app.service)) {
        app.service = [];
      }
      const existing = app.service.find(
        (s) => s?.$?.['android:name'] === serviceClass
      );
      if (existing) {
        existing.$['android:enabled'] = 'true';
        existing.$['android:exported'] = 'false';
        existing.$['android:foregroundServiceType'] = 'mediaProjection';
        existing.$['tools:replace'] = 'android:foregroundServiceType';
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
      console.log('[withLiveKitAndroid] MediaProjectionService tidak ditemukan (dilewati).');
    }

    return mod;
  });
}

function insertImportsCleanly(lines, importsToAdd) {
  const missing = importsToAdd.filter(
    (imp) => !lines.some((line) => line.trim() === imp.trim())
  );
  if (missing.length === 0) return lines;

  // Sisipkan tepat setelah baris import terakhir agar blok import tetap rapi
  let lastImportIdx = -1;
  let packageIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('package ')) packageIdx = i;
    if (trimmed.startsWith('import ')) lastImportIdx = i;
  }

  const next = [...lines];
  if (lastImportIdx >= 0) {
    next.splice(lastImportIdx + 1, 0, ...missing);
  } else if (packageIdx >= 0) {
    next.splice(packageIdx + 1, 0, '', ...missing);
  } else {
    next.unshift(...missing, '');
  }
  return next;
}

function buildLiveKitSetupLines(projectRoot, isKotlin) {
  const imports = [];
  const statements = [];

  const liveKitSrc = getLiveKitSrcRoot(projectRoot);
  const lkInfo =
    findSourceFile(liveKitSrc, 'LiveKitReactNative.kt') ||
    findSourceFile(liveKitSrc, 'LiveKitReactNative.java');
  const audioTypeInfo =
    findSourceFile(liveKitSrc, 'AudioType.kt') ||
    findSourceFile(liveKitSrc, 'AudioType.java');

  if (lkInfo) {
    const lkContent = lkInfo.content;
    const hasSetupMethod = /\bfun\s+setup\s*\(|\bvoid\s+setup\s*\(/.test(lkContent);
    const hasDefaultAudioType = /fun\s+setup\s*\([^)]*audioType\s*:\s*AudioType\s*=/.test(
      lkContent
    );
    const semi = isKotlin ? '' : ';';

    if (hasSetupMethod) {
      imports.push(`import ${lkInfo.packageName}.LiveKitReactNative${semi}`);

      if (isKotlin && hasDefaultAudioType) {
        // Default internal LiveKitReactNative.setup(this) sudah CommunicationAudioType()
        // sehingga aman dari perbedaan constructor/object AudioType antar versi.
        statements.push('LiveKitReactNative.setup(this)');
        console.log(
          `[withLiveKitAndroid] LiveKitReactNative.setup(this) (${lkInfo.packageName})`
        );
      } else if (audioTypeInfo) {
        const audioContent = audioTypeInfo.content;
        const isCommObject = /\bobject\s+CommunicationAudioType\b/.test(audioContent);
        const isCommClass = /\bclass\s+CommunicationAudioType\b/.test(audioContent);
        if (isCommObject) {
          imports.push(`import ${audioTypeInfo.packageName}.AudioType${semi}`);
          statements.push(`LiveKitReactNative.setup(this, AudioType.CommunicationAudioType)${semi}`);
          console.log(
            `[withLiveKitAndroid] LiveKitReactNative.setup(..., object CommunicationAudioType)`
          );
        } else if (isCommClass) {
          imports.push(`import ${audioTypeInfo.packageName}.AudioType${semi}`);
          statements.push(
            isKotlin
              ? 'LiveKitReactNative.setup(this, AudioType.CommunicationAudioType())'
              : 'LiveKitReactNative.setup(this, new AudioType.CommunicationAudioType());'
          );
          console.log(
            `[withLiveKitAndroid] LiveKitReactNative.setup(..., class CommunicationAudioType)`
          );
        } else {
          // Fallback aman: panggil setup(this) tanpa referensi AudioType yang berisiko mismatch
          statements.push(`LiveKitReactNative.setup(this)${semi}`);
          console.log(
            `[withLiveKitAndroid] Fallback LiveKitReactNative.setup(this) (${lkInfo.packageName})`
          );
        }
      } else {
        statements.push(`LiveKitReactNative.setup(this)${semi}`);
        console.log(
          `[withLiveKitAndroid] LiveKitReactNative.setup(this) tanpa AudioType (${lkInfo.packageName})`
        );
      }
    } else {
      console.log('[withLiveKitAndroid] Method setup() tidak ditemukan di LiveKitReactNative.');
    }
  } else {
    console.log('[withLiveKitAndroid] LiveKitReactNative tidak ditemukan (dilewati).');
  }

  const webrtcSrc = getWebRTCSrcRoot(projectRoot);
  const optionsInfo =
    findSourceFile(webrtcSrc, 'WebRTCModuleOptions.java') ||
    findSourceFile(webrtcSrc, 'WebRTCModuleOptions.kt');

  if (optionsInfo) {
    const hasGetInstance = /\bgetInstance\s*\(/.test(optionsInfo.content);
    const hasEnableProjection = /\benableMediaProjectionService\b/.test(optionsInfo.content);
    const semi = isKotlin ? '' : ';';

    if (hasGetInstance && hasEnableProjection) {
      imports.push(`import ${optionsInfo.packageName}.WebRTCModuleOptions${semi}`);
      statements.push(
        `WebRTCModuleOptions.getInstance().enableMediaProjectionService = true${semi}`
      );
      console.log(
        `[withLiveKitAndroid] WebRTCModuleOptions.enableMediaProjectionService = true (${optionsInfo.packageName})`
      );
    } else {
      console.log(
        `[withLiveKitAndroid] WebRTCModuleOptions ditemukan (${optionsInfo.packageName}), tapi getInstance/enableMediaProjectionService tidak lengkap (dilewati).`
      );
    }
  } else {
    console.log('[withLiveKitAndroid] WebRTCModuleOptions tidak ditemukan (dilewati).');
  }

  return { imports, statements };
}

function withLiveKitMainApplication(config) {
  return withMainApplication(config, (mod) => {
    const projectRoot = mod.modRequest.projectRoot;
    const isKotlin = mod.modResults.language === 'kt';
    const eol = mod.modResults.contents.includes('\r\n') ? '\r\n' : '\n';
    let lines = mod.modResults.contents.split(/\r?\n/);

    const { imports, statements } = buildLiveKitSetupLines(projectRoot, isKotlin);
    if (statements.length === 0) {
      console.log('[withLiveKitAndroid] Tidak ada baris setup LiveKit/WebRTC untuk disuntikkan.');
      return mod;
    }

    lines = insertImportsCleanly(lines, imports);

    const marker = '// ZoomAU LiveKit Native Setup';
    const alreadyInjected = lines.some((line) => line.includes(marker));
    if (!alreadyInjected) {
      const superIdx = lines.findIndex((line) =>
        /^\s*super\.onCreate\(\)\s*;?\s*$/.test(line)
      );
      if (superIdx >= 0) {
        const indentMatch = lines[superIdx].match(/^([ \t]*)/);
        const indent = indentMatch ? indentMatch[1] : '    ';
        const block = [
          `${indent}${marker}`,
          ...statements.map((stmt) => `${indent}${stmt}`),
        ];
        lines.splice(superIdx + 1, 0, ...block);
      } else {
        console.warn('[withLiveKitAndroid] Baris super.onCreate() tidak ditemukan di MainApplication.');
      }
    }

    mod.modResults.contents = lines.join(eol);
    return mod;
  });
}

/**
 * Pastikan buildType `release` memakai `signingConfigs.debug` agar APK standalone
 * (`app-release.apk`) langsung bisa dipasang di perangkat Android tanpa keystore kustom
 * dan berjalan mandiri tanpa server Metro (localhost:8081).
 */
function withReleaseDebugSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    const eol = mod.modResults.contents.includes('\r\n') ? '\r\n' : '\n';
    const lines = mod.modResults.contents.split(/\r?\n/);

    let insideBuildTypes = false;
    let buildTypesDepth = 0;
    let insideRelease = false;
    let releaseDepth = 0;
    let releaseClosingIdx = -1;
    let hasSigningConfigInRelease = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;

      if (!insideBuildTypes) {
        if (/^\s*buildTypes\s*\{/.test(line)) {
          insideBuildTypes = true;
          buildTypesDepth = opens - closes;
        }
        continue;
      }

      if (!insideRelease) {
        if (/^\s*release\s*\{/.test(line)) {
          insideRelease = true;
          releaseDepth = opens - closes;
        }
        buildTypesDepth += opens - closes;
        if (buildTypesDepth <= 0) {
          insideBuildTypes = false;
        }
        continue;
      }

      if (/^\s*signingConfig\b/.test(line)) {
        hasSigningConfigInRelease = true;
        const indent = (line.match(/^([ \t]*)/) || ['', '            '])[1];
        lines[i] = `${indent}signingConfig signingConfigs.debug`;
      }

      releaseDepth += opens - closes;
      buildTypesDepth += opens - closes;
      if (releaseDepth <= 0) {
        releaseClosingIdx = i;
        break;
      }
    }

    if (!hasSigningConfigInRelease && releaseClosingIdx >= 0) {
      lines.splice(
        releaseClosingIdx,
        0,
        '            signingConfig signingConfigs.debug'
      );
    }

    if (releaseClosingIdx >= 0) {
      console.log('[withLiveKitAndroid] Release buildType dikonfigurasi memakai signingConfigs.debug.');
    } else {
      console.warn('[withLiveKitAndroid] Blok buildTypes.release tidak ditemukan di app/build.gradle.');
    }

    mod.modResults.contents = lines.join(eol);
    return mod;
  });
}

function withWebRTCProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const proguardPath = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      const marker = '# ZoomAU LiveKit & WebRTC Keep Rules';
      const rules = [
        '',
        marker,
        '-keep class org.webrtc.** { *; }',
        '-keep class livekit.** { *; }',
        '-keep class io.livekit.** { *; }',
        '-keep class com.livekit.** { *; }',
        '-keep class com.oney.WebRTCModule.** { *; }',
        '',
      ].join('\n');

      if (fs.existsSync(proguardPath)) {
        const existing = fs.readFileSync(proguardPath, 'utf8');
        if (!existing.includes(marker)) {
          fs.writeFileSync(proguardPath, existing + rules, 'utf8');
          console.log('[withLiveKitAndroid] Keep rules WebRTC/LiveKit ditambahkan ke proguard-rules.pro.');
        }
      }
      return mod;
    },
  ]);
}

module.exports = function withLiveKitAndroid(config) {
  config = withLiveKitManifest(config);
  config = withLiveKitMainApplication(config);
  config = withReleaseDebugSigning(config);
  config = withWebRTCProguardRules(config);
  return config;
};
