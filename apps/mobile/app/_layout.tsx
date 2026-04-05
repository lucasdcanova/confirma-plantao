import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen was already handled by the native runtime.
})

export function ErrorBoundary({ error }: { error: Error }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#ffffff' }}>
      <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f172a', textAlign: 'center' }}>
        Ocorreu um erro inesperado
      </Text>
      <Text style={{ fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
        {error?.message || 'Tente reiniciar o aplicativo.'}
      </Text>
    </View>
  )
}

export default function RootLayout() {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {
      // Ignore race conditions when the splash screen is already hidden.
    })
  }, [])

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Stack screenOptions={{ headerShown: false }} />
        <StatusBar style="dark" backgroundColor="#ffffff" translucent={false} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
