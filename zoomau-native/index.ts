import { registerGlobals } from '@livekit/react-native';
import { registerRootComponent } from 'expo';

// Wajib dipanggil paling awal sebelum komponen LiveKit/WebRTC dimuat
registerGlobals();

import App from './App';

registerRootComponent(App);
