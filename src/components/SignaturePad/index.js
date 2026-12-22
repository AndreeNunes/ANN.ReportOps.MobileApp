import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useRef } from 'react';
import SignatureView from 'react-native-signature-canvas';
import { Ionicons } from '@expo/vector-icons';
import * as ScreenOrientation from 'expo-screen-orientation';

export default function SignaturePad({ descriptionText, onSave, saving = false, savingText = 'Salvando assinatura...' }) {
  const signatureRef = useRef(null);
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);

  const clear = () => {
    if (!saving) signatureRef.current?.clearSignature();
  };

  const confirm = () => {
    if (!saving) signatureRef.current?.readSignature();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.content, { flexDirection: isLandscape ? 'row' : 'column' }]}>
        <SignatureView
          ref={signatureRef}
          style={styles.canvas}
          onOK={onSave}
          onEmpty={() => Alert.alert('Atenção', 'Desenhe a assinatura antes de salvar.')}
          descriptionText={descriptionText}
          clearText="Limpar"
          confirmText="Salvar"
          backgroundColor="#fff"
          penColor="#000"
          webStyle={`
            html, body, .rotated-false, .m-signature-pad, .m-signature-pad--body {
              width: 100%;
              height: 100%;
              overflow: hidden;
            }
            .m-signature-pad, .m-signature-pad--body { border: none; }
            .m-signature-pad--footer { display: none; }
            .m-signature-pad--body canvas { touch-action: none; }
          `}
          webviewProps={{
            injectedJavaScript: `
              (function () {
                var resizeTimer;
                window.addEventListener('resize', function () {
                  window.clearTimeout(resizeTimer);
                  resizeTimer = window.setTimeout(function () {
                    if (typeof resizeCanvas === 'function') resizeCanvas();
                  }, 50);
                });
              })();
              true;
            `,
          }}
        />

        <View style={[styles.actions, isLandscape ? styles.actionsLandscape : styles.actionsPortrait]}>
          <TouchableOpacity
            accessibilityLabel="Limpar assinatura"
            accessibilityRole="button"
            disabled={saving}
            onPress={clear}
            activeOpacity={0.8}
            style={[styles.actionButton, styles.clearButton, isLandscape ? styles.clearLandscape : styles.clearPortrait, saving && styles.disabled]}
          >
            <Ionicons name="trash-outline" size={24} color="#334155" />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityLabel="Salvar assinatura"
            accessibilityRole="button"
            disabled={saving}
            onPress={confirm}
            activeOpacity={0.8}
            style={[styles.actionButton, styles.saveButton, saving && styles.disabled]}
          >
            <Ionicons name="checkmark-outline" size={28} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      {saving && (
        <View style={styles.savingOverlay}>
          <View style={styles.savingCard}>
            <ActivityIndicator size="large" color="#082481" />
            <Text style={styles.savingText}>{savingText}</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  content: { flex: 1 },
  canvas: { flex: 1 },
  actions: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  actionsLandscape: { width: 84, paddingHorizontal: 12, paddingVertical: 16 },
  actionsPortrait: { minHeight: 80, flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12 },
  actionButton: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  clearButton: { borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#f1f5f9' },
  clearLandscape: { marginBottom: 16 },
  clearPortrait: { marginRight: 16 },
  saveButton: { backgroundColor: '#082481' },
  disabled: { opacity: 0.5 },
  savingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savingCard: { minWidth: 190, borderRadius: 14, padding: 22, alignItems: 'center', backgroundColor: '#fff' },
  savingText: { marginTop: 12, color: '#0f172a', fontFamily: 'Inter-Regular' },
});
