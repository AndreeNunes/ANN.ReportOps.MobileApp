import React, { useCallback, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import * as ImagePicker from 'expo-image-picker';

import { getNeedsAssessmentById, updateNeedsAssessment } from '../../../storage/needs_assessment';
import { updateReport } from '../../../storage/report';
import { persistNeedsPhoto } from '../../../service/needsAssessmentMedia';
import styles from './styles';

export default function NeedsGallery({ route }) {
  const referenceId = route.params?.idReport;
  const group = route.params?.group;
  const title = route.params?.title || 'Fotos';
  const notesField = group === 'external_compressor'
    ? 'external_compressor_notes' : group === 'internal_compressor'
      ? 'internal_compressor_notes' : null;
  const [assessment, setAssessment] = useState(null);
  const [selected, setSelected] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteVisible, setNoteVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');

  useFocusEffect(useCallback(() => {
    getNeedsAssessmentById(referenceId).then(item => {
      setAssessment(item);
      setNotesDraft(notesField ? item?.[notesField] || '' : '');
    });
  }, [referenceId, notesField]));

  const photos = (assessment?.photos || []).filter(item => item.group === group);
  const saveNotes = async () => {
    if (!notesField || savingNotes) return;
    const note = notesDraft.trim();
    const previous = assessment?.[notesField] || '';
    if (note === previous) {
      setNotesDraft(note);
      return;
    }
    setSavingNotes(true);
    try {
      const next = await updateNeedsAssessment(referenceId, { [notesField]: note || null });
      if (!next) throw new Error('Levantamento não encontrado neste dispositivo.');
      await updateReport(referenceId, { sync: false });
      setAssessment(next);
      setNotesDraft(note);
      Toast.show({
        type: 'success',
        text1: note ? 'Observação salva' : 'Observação removida',
        text2: 'As alterações serão enviadas na próxima sincronização.',
      });
    } catch (error) {
      Alert.alert('Não foi possível salvar a observação', error.message || 'Tente novamente.');
    } finally {
      setSavingNotes(false);
    }
  };

  const addAssets = async assets => {
    if (!assets?.length) return;
    setBusy(true);
    try {
      const current = await getNeedsAssessmentById(referenceId);
      const added = [];
      for (const asset of assets) {
        added.push(await persistNeedsPhoto(asset, referenceId, group));
      }
      const next = await updateNeedsAssessment(referenceId, {
        photos: [...(current.photos || []), ...added],
      });
      await updateReport(referenceId, { sync: false });
      setAssessment(next);
    } catch (error) {
      Alert.alert('Não foi possível adicionar fotos', error.message || 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  };
  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permissão necessária', 'Conceda acesso à câmera para fotografar.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'], quality: 0.8,
    });
    if (!result.canceled) await addAssets(result.assets);
  };
  const choosePhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permissão necessária', 'Conceda acesso à galeria para selecionar fotos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true, selectionLimit: 0, quality: 0.8,
    });
    if (!result.canceled) await addAssets(result.assets);
  };
  const editNote = photo => {
    setSelected(photo);
    setNoteDraft(photo.note || '');
    setNoteVisible(true);
  };
  const saveNote = async () => {
    if (!selected) return;
    const current = await getNeedsAssessmentById(referenceId);
    const next = await updateNeedsAssessment(referenceId, {
      photos: (current.photos || []).map(photo => photo.id === selected.id
        ? { ...photo, note: noteDraft.trim() || null } : photo),
    });
    await updateReport(referenceId, { sync: false });
    setAssessment(next);
    setNoteVisible(false);
    setSelected(null);
  };
  const removePhoto = photo => {
    Alert.alert('Remover foto?', 'Ela será removida do bucket na próxima sincronização.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: async () => {
        const current = await getNeedsAssessmentById(referenceId);
        const next = await updateNeedsAssessment(referenceId, {
          photos: (current.photos || []).filter(item => item.id !== photo.id),
        });
        await updateReport(referenceId, { sync: false });
        setAssessment(next);
        setSelected(null);
      } },
    ]);
  };

  return <KeyboardAvoidingView
    style={styles.page}
    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
  >
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={[styles.row, { marginBottom: 20 }]}>
        <View style={[styles.topicIcon, { width: 48, height: 48, borderRadius: 16, backgroundColor: '#082481' }]}><Ionicons name="images-outline" size={25} color="#fff" /></View>
        <View style={{ flex: 1 }}><Text style={[styles.cardTitle, { fontSize: 18 }]}>{title}</Text><Text style={styles.cardSub}>Registre as condições do equipamento.</Text></View>
        <View style={styles.badge}><Text style={{ color: '#082481', fontFamily: 'Inter-Bold' }}>{photos.length} {photos.length === 1 ? 'foto' : 'fotos'}</Text></View>
      </View>
      {!!notesField && <View style={{ marginBottom: 16 }}>
        <Text style={styles.sectionTitle}>Observações de identificação</Text>
        <TextInput multiline value={notesDraft} onChangeText={setNotesDraft} maxLength={2000} placeholder="Observações opcionais" style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, minHeight: 80, padding: 12, textAlignVertical: 'top', fontFamily: 'Inter-Regular' }} />
      </View>}
      {!!photos.length ? <View style={styles.photoGrid}>{photos.map(photo => <TouchableOpacity key={photo.id} style={styles.photoItem} onPress={() => setSelected(photo)} onLongPress={() => editNote(photo)}>
        <Image source={{ uri: photo.localUri || undefined }} style={styles.photo} />
        {!!photo.note && <View style={styles.photoBadge}><Ionicons name="chatbubble-ellipses" size={13} color="#fff" /></View>}
      </TouchableOpacity>)}</View> : <View style={styles.empty}>
        <View style={[styles.topicIcon, { width: 66, height: 66, borderRadius: 33 }]}><Ionicons name="camera-outline" size={32} color="#0c4a8a" /></View>
        <Text style={styles.emptyTitle}>Nenhuma foto adicionada</Text>
        <Text style={styles.emptyText}>Use a câmera ou escolha imagens da galeria para documentar este item.</Text>
      </View>}
    </ScrollView>
    <View style={styles.bottomActions}>
      <TouchableOpacity disabled={busy || savingNotes} onPress={takePhoto} style={[styles.action, { backgroundColor: '#082481' }, (busy || savingNotes) && { opacity: 0.55 }]}><Ionicons name="camera-outline" size={20} color="#fff" /><Text style={[styles.actionText, { color: '#fff' }]}>Câmera</Text></TouchableOpacity>
      <TouchableOpacity disabled={busy || savingNotes} onPress={choosePhotos} style={[styles.action, { backgroundColor: '#eaf2ff', borderWidth: 1, borderColor: '#b9d8ff' }, (busy || savingNotes) && { opacity: 0.55 }]}><Ionicons name="images-outline" size={20} color="#0c4a8a" /><Text style={[styles.actionText, { color: '#0c4a8a' }]}>Galeria</Text></TouchableOpacity>
      {!!notesField && <TouchableOpacity disabled={busy || savingNotes} onPress={saveNotes} style={[styles.action, { backgroundColor: '#15803d' }, (busy || savingNotes) && { opacity: 0.55 }]}><Ionicons name={savingNotes ? 'sync-outline' : 'checkmark-circle-outline'} size={20} color="#fff" /><Text style={[styles.actionText, { color: '#fff' }]}>{savingNotes ? 'Salvando' : 'Salvar'}</Text></TouchableOpacity>}
    </View>
    <Modal visible={!!selected && !noteVisible} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.94)', justifyContent: 'center' }}>
        <TouchableOpacity onPress={() => setSelected(null)} style={{ position: 'absolute', top: 44, right: 20, zIndex: 2, padding: 8 }}><Ionicons name="close" size={28} color="#fff" /></TouchableOpacity>
        {!!selected?.localUri && <Image source={{ uri: selected.localUri }} resizeMode="contain" style={{ width: '100%', height: '75%' }} />}
        {!!selected?.note && <Text style={{ color: '#fff', padding: 16 }}>{selected.note}</Text>}
        <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center', padding: 16 }}>
          <TouchableOpacity onPress={() => editNote(selected)} style={{ padding: 10 }}><Text style={{ color: '#fff' }}>Editar observação</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => removePhoto(selected)} style={{ padding: 10 }}><Text style={{ color: '#fecaca' }}>Remover foto</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
    <Modal visible={noteVisible} animationType="slide" onRequestClose={() => setNoteVisible(false)}>
      <KeyboardAvoidingView
        style={{ flex: 1, padding: 16, backgroundColor: '#fff' }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Text style={[styles.sectionTitle, { fontSize: 18 }]}>Observação da foto</Text>
        <TextInput multiline value={noteDraft} onChangeText={setNoteDraft} maxLength={2000} placeholder="Digite uma observação opcional" style={{ minHeight: 160, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, textAlignVertical: 'top' }} />
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={saveNote} style={{ backgroundColor: '#082481', padding: 15, borderRadius: 10, alignItems: 'center' }}><Text style={{ color: '#fff', fontFamily: 'Inter-SemiBold' }}>Salvar</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setNoteVisible(false)} style={{ padding: 15, alignItems: 'center' }}><Text>Cancelar</Text></TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  </KeyboardAvoidingView>;
}
