import React, { useEffect, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import SignatureView from 'react-native-signature-canvas';
import * as FileSystem from 'expo-file-system/legacy';
import { Alert, View, TouchableOpacity, useWindowDimensions } from 'react-native';
import { updateOrderService } from '../../../../storage/order_service';
import { updateReport } from '../../../../storage/report';
import { Ionicons } from '@expo/vector-icons';
import * as ScreenOrientation from 'expo-screen-orientation';

export default function Signature({ route, navigation }) {
    const id = route?.params?.id || null;
    const orderService = route?.params?.orderService || null;
    const signatureRef = useRef(null);
    const { width, height } = useWindowDimensions();
    const isLandscape = width > height;

    useEffect(() => {
        const lockLandscape = async () => {
            try {
                await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
            } catch (_e) {
                // ignore
            }
        };
        lockLandscape();
        return () => {
            // As demais telas foram pensadas para retrato.
            ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
        };
    }, []);

    const handleOK = async (signature) => {
        try {
            if (!signature) return;
            const base64 = signature.replace('data:image/png;base64,', '');

            const dir = `${FileSystem.documentDirectory}signatures`;
            
            try {
                await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
            } catch (_e) {
                // diretório pode já existir; ignorar
            }

            const filename = `signature_${id ?? 'os'}_${Date.now()}.png`;
            const filepath = `${dir}/${filename}`;

            const encoding = (FileSystem?.EncodingType?.Base64) ? FileSystem.EncodingType.Base64 : 'base64';
            await FileSystem.writeAsStringAsync(filepath, base64, { encoding });

            await updateOrderService(id, { signature: filepath });
            await updateReport(id, { sync: false });

            navigation.goBack();
        } catch (e) {
            console.error('Erro ao salvar assinatura:', e);
            Alert.alert('Erro', 'Não foi possível salvar a assinatura.');
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
            <View style={{ flex: 1, flexDirection: isLandscape ? 'row' : 'column' }}>
                <SignatureView
                    ref={signatureRef}
                    style={{ flex: 1 }}
                    onOK={handleOK}
                    onEmpty={() => Alert.alert('Atenção', 'Desenhe a assinatura antes de salvar.')}
                    descriptionText="Assine aqui"
                    clearText="Limpar"
                    confirmText="Salvar"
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
                            window.addEventListener('resize', function () {
                                if (typeof resizeCanvas === 'function') resizeCanvas();
                            });
                            true;
                        `,
                    }}
                    backgroundColor="#ffffff"
                    penColor="#000000"
                />

                <View
                    style={{
                        width: isLandscape ? 84 : '100%',
                        minHeight: isLandscape ? undefined : 80,
                        flexDirection: isLandscape ? 'column' : 'row',
                        paddingHorizontal: isLandscape ? 12 : 16,
                        paddingVertical: isLandscape ? 16 : 12,
                        backgroundColor: 'rgba(255,255,255,0.85)',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <TouchableOpacity
                        onPress={() => signatureRef.current?.clearSignature()}
                        activeOpacity={0.8}
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: 28,
                            borderWidth: 1,
                            borderColor: '#CCC',
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: '#f2f2f2',
                            marginRight: isLandscape ? 0 : 16,
                            marginBottom: isLandscape ? 16 : 0,
                        }}
                    >
                        <Ionicons name="trash-outline" size={24} color="#333" accessibilityLabel="Limpar assinatura" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => signatureRef.current?.readSignature()}
                        activeOpacity={0.8}
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: 28,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: '#082481',
                        }}
                    >
                        <Ionicons name="checkmark-outline" size={28} color="#fff" accessibilityLabel="Salvar assinatura" />
                    </TouchableOpacity>
                </View>
            </View>
        </SafeAreaView>
    );
}
