// Punto de entrada: Expo Router + el handler del widget de Android (react-native-android-widget)
// + la tarjeta del widget "Nota de voz", que se dibuja en su propia pantalla (VoiceNoteActivity).
import 'expo-router/entry';
// Los estilos de NativeWind se cargan aquí para que también los tenga la tarjeta (no pasa por app/_layout)
import './global.css';
import { AppRegistry } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './src/widget/widgetTaskHandler';
import VoiceNoteWindow from './src/widget/voiceNote/VoiceNoteWindow';
import { configureNotifications } from './src/lib/notifications';

registerWidgetTaskHandler(widgetTaskHandler);
configureNotifications();
// Nombre que usa VoiceNoteActivity (plugins/withVoiceNoteActivity.js)
AppRegistry.registerComponent('NekoVoiceNote', () => VoiceNoteWindow);
