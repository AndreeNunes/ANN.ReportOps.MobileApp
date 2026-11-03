import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import LottieView from 'lottie-react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { generatePDF } from 'react-native-html-to-pdf';

import Button from '../../../components/Button';
import InfoBanner from '../../../components/InfoBanner';
import BottomSheetComponent from '../../../components/BottomSheet';
import { getNeedsAssessmentById, updateNeedsAssessment } from '../../../storage/needs_assessment';
import { replaceNeedsFromServer, updateReport } from '../../../storage/report';
import { SUPPLIES, NAMEPLATES } from '../../../storage/types/needs_assessment';
import { reportsService } from '../../../service/reports';
import { hydrateNeedsMedia, syncNeedsMedia } from '../../../service/needsAssessmentMedia';
import { isConnectedNetwork } from '../../../util/network';
import { needsAssessmentTemplate } from '../../../../templates/needsAssessmentTemplate';
import { needsAssessmentLogo } from '../../../../templates/needsAssessmentLogo';
import styles from './styles';

function Topic({ title, subtitle, icon, onPress }) {
  return (
    <TouchableOpacity style={styles.topic} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.topicIcon}><Ionicons name={icon} size={18} color="#082481" /></View>
      <View style={styles.topicBody}>
        <Text style={styles.topicTitle}>{title}</Text>
        <Text style={styles.topicSubtitle} numberOfLines={1}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={24} color="#082481" />
    </TouchableOpacity>
  );
}

export default function ReportNeedsAssessment({ navigation, route }) {
  const reportId = route.params?.id;
  const referenceId = route.params?.idReport;
  const [assessment, setAssessment] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState('idle');
  const [syncText, setSyncText] = useState('');
  const syncSheet = useRef(null);

  useFocusEffect(useCallback(() => {
    getNeedsAssessmentById(referenceId).then(setAssessment);
  }, [referenceId]));

  const count = group => (assessment?.photos || []).filter(item => item.group === group).length;
  const countText = group => {
    const value = count(group);
    return value ? `${value} ${value === 1 ? 'foto' : 'fotos'}` : 'Adicionar fotos';
  };
  const openGallery = (group, title) => navigation.navigate('NeedsGallery', {
    idReport: referenceId, group, title,
  });

  const handleGeneratePDF = async () => {
    try {
      const current = await getNeedsAssessmentById(referenceId);
      if (!current?.equipament) {
        Alert.alert('Equipamento necessário', 'Selecione o equipamento antes de gerar o PDF.');
        return;
      }
      for (const photo of current.photos || []) {
        if (!photo.localUri?.startsWith('file://') || !(await FileSystem.getInfoAsync(photo.localUri)).exists) {
          throw new Error(`A foto de ${photo.group} ainda não está disponível offline. Sincronize para baixá-la.`);
        }
      }
      const { filePath } = await generatePDF({
        html: needsAssessmentTemplate({ ...current, logo: needsAssessmentLogo }),
        fileName: `levantamento_necessidade_${referenceId}`,
      });
      navigation.navigate('PreviewPDF', { pdfPath: filePath });
    } catch (error) {
      Alert.alert('Não foi possível gerar o PDF', error.message || 'Verifique as fotos do relatório.');
    }
  };

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncStatus('loading');
    setSyncText('Preparando o levantamento...');
    syncSheet.current?.expand();
    try {
      if (!await isConnectedNetwork()) throw new Error('Sem conexão com a internet.');
      const current = await getNeedsAssessmentById(referenceId);
      if (!current?.company?.id) throw new Error('Empresa do relatório não encontrada.');
      if (!current?.equipament?.id) throw new Error('Selecione o equipamento antes de sincronizar.');
      setSyncText('Salvando relatório...');
      const report = await reportsService.addReport({
        id: reportId, id_reference: referenceId, type: 'NEEDS_ASSESSMENT',
      });
      if (!report.success) throw new Error(report.message || 'Falha ao enviar o relatório.');
      const payload = {
        id: referenceId,
        needs_assessment: {
          id_company: current.company.id,
          id_equipament: current.equipament.id,
          base_updated_at: current.remote_updated_at || null,
          external_compressor_notes: current.external_compressor_notes,
          internal_compressor_notes: current.internal_compressor_notes,
          ...Object.fromEntries(SUPPLIES.map(([key]) => [key, current[key] ?? null])),
        },
      };
      setSyncText('Salvando respostas...');
      const reference = report.is_exists
        ? await reportsService.putReportReference(payload)
        : await reportsService.addReportReference(payload);
      if (!reference.success) {
        const error = new Error(reference.message || 'Falha ao salvar os dados do levantamento.');
        error.status = reference.status;
        throw error;
      }
      current.remote_updated_at = reference.data?.data?.updated_at || current.remote_updated_at;
      await updateNeedsAssessment(referenceId, { remote_updated_at: current.remote_updated_at });
      await syncNeedsMedia(referenceId, current, ({ phase, completed, total }) => {
        setSyncText(phase === 'confirm'
          ? 'Confirmando fotos no servidor...'
          : total ? `Enviando fotos (${completed}/${total})...` : 'Verificando fotos...');
      });
      await updateReport(referenceId, { sync: true });
      setAssessment(await getNeedsAssessmentById(referenceId));
      setSyncText('Relatório e fotos sincronizados.');
      setSyncStatus('success');
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'Falha ao sincronizar.';
      setSyncText(message);
      setSyncStatus('error');
      if (error.status === 409 || error.response?.status === 409) {
        Alert.alert('Conflito de sincronização', message, [
          { text: 'Manter neste aparelho', style: 'cancel' },
          { text: 'Carregar versão do servidor', onPress: async () => {
            const remote = await reportsService.getNeedsAssessmentSync(referenceId);
            if (!remote.success) {
              Alert.alert('Falha ao carregar', remote.message);
              return;
            }
            try {
              await replaceNeedsFromServer(remote.data);
              await hydrateNeedsMedia(null, referenceId);
              setAssessment(await getNeedsAssessmentById(referenceId));
              Alert.alert('Versão atualizada', 'O levantamento do servidor foi baixado para este aparelho.');
            } catch (loadError) {
              Alert.alert('Falha ao carregar', loadError.message || 'Tente novamente.');
            }
          } },
        ]);
      }
    } finally {
      setSyncing(false);
      setTimeout(() => syncSheet.current?.close(), 1600);
    }
  };

  if (!assessment) return <View style={styles.page}><ActivityIndicator style={{ marginTop: 36 }} size="large" color="#082481" /></View>;
  return <>
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <InfoBanner storageKey="@banner_needs_overview" message="Complete as seções abaixo. Respostas e fotos ficam disponíveis offline até a sincronização." />
      <View style={styles.summary}>
        <View style={styles.summaryRow}><Ionicons name="document-text-outline" size={18} color="#0c2168" /><Text style={styles.summaryLabel}>Relatório</Text><Text style={styles.summaryValue}>Levantamento de necessidade</Text></View>
        <View style={styles.summaryRow}><Ionicons name="business-outline" size={18} color="#0c2168" /><Text style={styles.summaryLabel}>Empresa</Text><Text style={styles.summaryValue} numberOfLines={1}>{assessment.company?.name || '—'}</Text></View>
        <View style={styles.summaryRow}><Ionicons name="construct-outline" size={18} color="#0c2168" /><Text style={styles.summaryLabel}>Equipamento</Text><Text style={styles.summaryValue} numberOfLines={1}>{assessment.equipament?.name || '—'}</Text></View>
      </View>
      <Text style={styles.sectionTitle}>Preenchimento</Text>
      <Topic title="Dados do equipamento" subtitle={assessment.equipament?.name || 'Selecionar equipamento'} icon="construct-outline" onPress={() => navigation.navigate('NeedsEquipment', { idReport: referenceId })} />
      <Topic title="Identificação do compressor externo" subtitle={countText('external_compressor')} icon="camera-outline" onPress={() => openGallery('external_compressor', 'Compressor externo')} />
      <Topic title="Identificação do compressor interno" subtitle={countText('internal_compressor')} icon="images-outline" onPress={() => openGallery('internal_compressor', 'Compressor interno')} />
      <Topic title="Identificação de insumos" subtitle={`${SUPPLIES.filter(([key]) => assessment[key] != null).length} de 7 respondidos`} icon="filter-outline" onPress={() => navigation.navigate('NeedsSupplies', { idReport: referenceId })} />
      <Topic title="Identificação de plaquetas" subtitle={`${NAMEPLATES.reduce((total, [key]) => total + count(key), 0)} fotos`} icon="albums-outline" onPress={() => navigation.navigate('NeedsPlates', { idReport: referenceId })} />
      <View style={styles.actions}>
        <Button title="Gerar PDF" variant="secondary" onPress={handleGeneratePDF} leftIcon={<Ionicons name="document-text-outline" size={22} color="#fff" />} />
        <Button title="Sincronizar" onPress={handleSync} disabled={syncing} leftIcon={<Ionicons name="sync-outline" size={22} color="#fff" />} />
      </View>
    </ScrollView>
    <BottomSheetComponent bottomSheetRef={syncSheet} title={syncStatus === 'loading' ? 'Sincronizando' : syncStatus === 'success' ? 'Concluído' : 'Falhou'}>
      <View style={{ alignItems: 'center', paddingVertical: 8 }}>
        {syncStatus === 'loading' && <LottieView source={require('../../../../assets/animations/loading_sync.json')} autoPlay loop style={{ width: 140, height: 140 }} />}
        {syncStatus === 'success' && <LottieView source={require('../../../../assets/animations/success_sync.json')} autoPlay loop={false} style={{ width: 140, height: 140 }} />}
        {syncStatus === 'error' && <LottieView source={require('../../../../assets/animations/error_sync.json')} autoPlay loop={false} style={{ width: 140, height: 140 }} />}
        <Text style={{ marginTop: 8, fontFamily: 'Inter-Regular', textAlign: 'center', color: '#333' }}>{syncText}</Text>
      </View>
    </BottomSheetComponent>
  </>;
}
