import { useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StatusBar,
  Text,
  View,
} from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import Constants from 'expo-constants'
import { WebView } from 'react-native-webview'
import type {
  ShouldStartLoadRequest,
  WebViewErrorEvent,
  WebViewHttpErrorEvent,
  WebViewNavigation,
} from 'react-native-webview/lib/WebViewTypes'

const DEFAULT_PWA_URL = 'https://plantaosync.onrender.com'
const DEFAULT_PWA_LOGIN_URL = `${DEFAULT_PWA_URL}/login`
const LEGACY_PWA_HOSTS = new Set(['confirmaplantao.com.br', 'www.confirmaplantao.com.br'])
const BRAND = '#4ECDC4'
const HTTP_URL_PATTERN =
  /^(https?):\/\/([^/\s?#]+)(\/[^\s?#]*)?(\?[^\s#]*)?(#[^\s]*)?$/i

const WEBVIEW_VIEWPORT_LOCK_SCRIPT = `
  (function () {
    const content = 'width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover';
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', content);
  })();
  true;
`

type ParsedHttpUrl = {
  hash: string
  host: string
  path: string
  protocol: 'http' | 'https'
  query: string
}

function parseHttpUrl(raw: string): ParsedHttpUrl | null {
  const match = raw.match(HTTP_URL_PATTERN)
  if (!match) return null
  const protocol = match[1]?.toLowerCase()
  if (protocol !== 'http' && protocol !== 'https') return null
  return {
    protocol,
    host: match[2],
    path: match[3] ?? '',
    query: match[4] ?? '',
    hash: match[5] ?? '',
  }
}

function normalizeUrl(raw?: string) {
  if (!raw) return DEFAULT_PWA_URL
  const trimmed = raw.trim()
  if (trimmed === '') return DEFAULT_PWA_URL
  const withProtocol =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`
  const parsed = parseHttpUrl(withProtocol)
  if (!parsed) return DEFAULT_PWA_URL
  if (LEGACY_PWA_HOSTS.has(parsed.host.toLowerCase())) return DEFAULT_PWA_URL
  return `${parsed.protocol}://${parsed.host}${parsed.path}${parsed.query}${parsed.hash}`
}

function ensureLoginEntry(urlString: string) {
  const parsed = parseHttpUrl(urlString)
  if (!parsed) return DEFAULT_PWA_LOGIN_URL
  const path = parsed.path === '' || parsed.path === '/' ? '/login' : parsed.path
  return `${parsed.protocol}://${parsed.host}${path}${parsed.query}${parsed.hash}`
}

function AppContent() {
  const insets = useSafeAreaInsets()
  const webviewRef = useRef<WebView>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hasError, setHasError] = useState(false)
  const [errorDetails, setErrorDetails] = useState<string | null>(null)
  const [currentUrl, setCurrentUrl] = useState<string | null>(null)

  const pwaUrl = useMemo(() => {
    const fromEnv = process.env.EXPO_PUBLIC_PWA_URL
    const fromExpoExtra = Constants.expoConfig?.extra?.pwaUrl as string | undefined
    return ensureLoginEntry(normalizeUrl(fromEnv ?? fromExpoExtra ?? DEFAULT_PWA_URL))
  }, [])

  const prefersDesktopContent = Platform.OS === 'ios' && Platform.isPad

  const handleShouldStartLoadWithRequest = (request: ShouldStartLoadRequest) => {
    const url = request.url
    if (url.startsWith('http://') || url.startsWith('https://')) return true
    void Linking.openURL(url).catch(() => {})
    return false
  }

  const handleNavigationStateChange = (_event: WebViewNavigation) => {
    setCurrentUrl(_event.url)
  }

  const handleWebViewError = (event: WebViewErrorEvent) => {
    const { code, description, domain, url } = event.nativeEvent
    const details = `Erro de rede (code=${code}${domain ? `, domain=${domain}` : ''}) em ${url}: ${description}`
    setIsLoading(false)
    setHasError(true)
    setErrorDetails(details)
  }

  const handleWebViewHttpError = (event: WebViewHttpErrorEvent) => {
    const { statusCode, description, url } = event.nativeEvent
    const details = `HTTP ${statusCode} em ${url}: ${description}`
    setIsLoading(false)
    setHasError(true)
    setErrorDetails(details)
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff', paddingTop: insets.top }}>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

      <WebView
        ref={webviewRef}
        source={{ uri: pwaUrl }}
        style={{ flex: 1 }}
        startInLoadingState
        javaScriptEnabled
        domStorageEnabled
        scalesPageToFit={false}
        textZoom={100}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        contentMode={prefersDesktopContent ? 'desktop' : 'recommended'}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        bounces={false}
        allowsBackForwardNavigationGestures
        setSupportMultipleWindows={false}
        injectedJavaScriptBeforeContentLoaded={WEBVIEW_VIEWPORT_LOCK_SCRIPT}
        onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
        onNavigationStateChange={handleNavigationStateChange}
        onLoadStart={() => {
          setIsLoading(true)
          setHasError(false)
          setErrorDetails(null)
        }}
        onLoadEnd={() => setIsLoading(false)}
        onError={handleWebViewError}
        onHttpError={handleWebViewHttpError}
      />

      {isLoading && !hasError && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: 'rgba(255,255,255,0.7)',
          }}
        >
          <ActivityIndicator size="large" color={BRAND} />
        </View>
      )}

      {hasError && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 24,
            backgroundColor: '#ffffff',
            gap: 12,
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f172a', textAlign: 'center' }}>
            Nao foi possivel carregar o app
          </Text>
          <Text style={{ fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 20 }}>
            Verifique sua conexao e tente novamente.
          </Text>
          {!!errorDetails && (
            <Text style={{ fontSize: 12, color: '#475569', textAlign: 'center', lineHeight: 18 }}>
              {errorDetails}
            </Text>
          )}
          {!!currentUrl && (
            <Text style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', lineHeight: 16 }}>
              URL atual: {currentUrl}
            </Text>
          )}
          <Pressable
            onPress={() => {
              setHasError(false)
              setIsLoading(true)
              setErrorDetails(null)
              webviewRef.current?.reload()
            }}
            style={({ pressed }) => ({
              marginTop: 6,
              borderRadius: 12,
              backgroundColor: BRAND,
              paddingHorizontal: 16,
              paddingVertical: 10,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ color: '#ffffff', fontWeight: '700' }}>Tentar novamente</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  )
}
