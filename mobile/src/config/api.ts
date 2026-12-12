import { NativeModules, Platform } from 'react-native';

/**
 * 1. Resolve automaticamente a URL base da API do SERENA Hub sem dependências externas:
 * 2. Em desenvolvimento local, extrai o IPv4 dinâmico da rede direto do
 *    NativeModules.SourceCode.scriptURL do React Native (funciona no Expo Go, Android e iOS).
 * 3. Na Web, usa window.location.hostname automaticamente.
 */
export function resolveDefaultApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  // Extrai o IPv4 dinâmico da URL do bundle do React Native (ex.: "http://192.168.1.15:8081/...")
  const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^/:]+)/);
    const detectedIpv4 = match?.[1];
    if (detectedIpv4 && detectedIpv4 !== 'localhost' && detectedIpv4 !== '127.0.0.1') {
      return `http://${detectedIpv4}:3000`;
    }
  }

  // Na Web, usa o mesmo hostname de onde a página foi carregada
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:3000`;
  }

  // Fallback para emulador Android padrão ou iOS Simulator
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000';
  }

  return 'http://localhost:3000';
}

export const DEFAULT_API_BASE_URL = resolveDefaultApiBaseUrl();