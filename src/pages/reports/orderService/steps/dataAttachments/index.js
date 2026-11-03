import { View, Text, Image, FlatList, KeyboardAvoidingView, Modal, Platform, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import Button from "../../../../../components/Button";
import { useEffect, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import styles from "./styles";
import { updateOrderService } from "../../../../../storage/order_service";
import BottomSheetComponent from "../../../../../components/BottomSheet";
import TextInput from "../../../../../components/TextInput";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from 'expo-image-picker';
import { getRemoteMedia, persistLocalMedia } from '../../../../../service/reportOrdemServiceAttachment';

export default function DataAttachments({ route, navigation }) {
  const id = route?.params?.id || null;
  const orderService = route?.params?.orderService || null;

  const [photos, setPhotos] = useState(orderService?.attachments || []);
  const photosRef = useRef([]);
  const [notes, setNotes] = useState(orderService?.attachments_notes || {});
  const notesRef = useRef({});
  const [remoteMediaStatus, setRemoteMediaStatus] = useState('idle');
  const [remoteMediaError, setRemoteMediaError] = useState(null);
  const [remoteMediaAttempt, setRemoteMediaAttempt] = useState(0);

  const [viewerVisible, setViewerVisible] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const bottomSheetRef = useRef(null);
  const [actionUri, setActionUri] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isObservationModalVisible, setIsObservationModalVisible] = useState(false);
  const [observationText, setObservationText] = useState('');
  const [observationUris, setObservationUris] = useState([]);

  const takePhoto = async (photoUri) => {
    if (!photoUri) return;

    photosRef.current = [...photosRef.current, photoUri];

    await updateOrderService(id, {
      attachments: photosRef.current,
    });

    setPhotos(photosRef.current);
  }

  const openViewer = (uri) => {
    if (!uri) return;
    setSelectedPhoto(uri);
    setViewerVisible(true);
  }

  const closeViewer = () => {
    setViewerVisible(false);
    setSelectedPhoto(null);
  }

  useEffect(() => {
    if (orderService) {
      setPhotos(orderService?.attachments || []);
      photosRef.current = [...orderService?.attachments || []];
      setNotes(orderService?.attachments_notes || {});
      notesRef.current = { ...(orderService?.attachments_notes || {}) };
    }
  }, [orderService]);

  useEffect(() => {
    let active = true;

    const loadRemoteMedia = async () => {
      if (!id || (orderService?.attachments || []).some((uri) => String(uri).startsWith('file://'))) return;

      try {
        setRemoteMediaStatus('loading');
        setRemoteMediaError(null);
        const remoteMedia = await getRemoteMedia(id);
        if (!active) return;
        if (remoteMedia.length === 0) {
          setRemoteMediaStatus('loaded');
          return;
        }

        const remotePhotos = remoteMedia
          .filter((item) => item.type === 'photo')
          .map((item) => item.download_url);
        const remoteNotes = {};
        for (const item of remoteMedia) {
          if (item.type === 'photo' && item.note) {
            remoteNotes[item.download_url] = item.note;
          }
        }

        const signatureItem = remoteMedia.find((item) => item.type === 'signature');
        const media = {
          photos: remoteMedia
            .filter((item) => item.type === 'photo')
            .map((item) => ({
              id: item.id,
              type: item.type,
              localUri: item.download_url,
              objectKey: item.object_key,
              uploadStatus: 'uploaded',
              contentType: item.content_type,
              sizeBytes: item.size_bytes,
              note: item.note || null,
            })),
          signature: signatureItem
            ? {
                id: signatureItem.id,
                type: signatureItem.type,
                localUri: signatureItem.download_url,
                objectKey: signatureItem.object_key,
                uploadStatus: 'uploaded',
                contentType: signatureItem.content_type,
                sizeBytes: signatureItem.size_bytes,
                note: null,
              }
            : null,
        };

        photosRef.current = remotePhotos;
        notesRef.current = remoteNotes;
        setPhotos(remotePhotos);
        setNotes(remoteNotes);
        await updateOrderService(id, {
          attachments: remotePhotos,
          attachments_notes: remoteNotes,
          signature: signatureItem?.download_url || null,
          media,
        });
        if (active) setRemoteMediaStatus('loaded');
      } catch (error) {
        if (!active) return;
        console.warn('[attachments] Falha ao carregar mídias remotas:', error?.message);
        setRemoteMediaStatus('error');
        setRemoteMediaError(error?.message || 'Não foi possível carregar as fotos salvas.');
      }
    };

    loadRemoteMedia();
    return () => {
      active = false;
    };
  }, [id, orderService, remoteMediaAttempt]);

  const selectFromGallery = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permissão necessária', 'Conceda acesso à galeria para selecionar fotos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        allowsMultipleSelection: true,
        selectionLimit: 0, // 0/undefined para sem limite no Android moderno; iOS >=14 respeita allowsMultipleSelection
      });
      if (result.canceled) return;
      const assets = result.assets || [];
      const selectedUris = assets.map(a => a?.uri).filter(Boolean);
      if (!selectedUris.length) return;
      const uris = await Promise.all(
        selectedUris.map((uri) => persistLocalMedia(uri, id, 'photo'))
      );
      const next = [...(photosRef.current || []), ...uris];
      photosRef.current = next;
      await updateOrderService(id, { attachments: next });
      setPhotos(next);
      // Abrir modal para adicionar observação (opcional) às fotos recém-selecionadas
      openObservationForUris(uris);
    } catch (e) {
      Alert.alert('Erro', 'Não foi possível selecionar imagens agora.');
    }
  };

  const openActions = (uri) => {
    if (!uri) return;
    setActionUri(uri);
    bottomSheetRef.current?.expand?.();
  }

  const closeActions = () => {
    bottomSheetRef.current?.close?.();
    setActionUri(null);
    setIsDeleting(false);
  }

  const deletePhoto = async () => {
    if (!actionUri) return;
    try {
      setIsDeleting(true);
      const filtered = photosRef.current.filter(p => p !== actionUri);
      const nextNotes = { ...(notesRef.current || {}) };
      delete nextNotes[actionUri];
      photosRef.current = filtered;
      notesRef.current = nextNotes;
      await updateOrderService(id, {
        attachments: filtered,
        attachments_notes: nextNotes,
      });
      setPhotos(filtered);
      setNotes(nextNotes);
      if (selectedPhoto === actionUri) {
        setViewerVisible(false);
        setSelectedPhoto(null);
      }
      closeActions();
    } finally {
      setIsDeleting(false);
    }
  }

  const deleteObservation = async () => {
    if (!actionUri) return;
    const next = { ...(notesRef.current || {}) };
    delete next[actionUri];
    notesRef.current = next;
    await updateOrderService(id, { attachments_notes: next });
    setNotes(next);
    closeActions();
  }

  const openObservationForUris = (uris = []) => {
    setObservationUris(uris);
    // Se for edição de uma única foto (via actionUri), pré-carregar
    if (uris.length === 1) {
      setObservationText(notesRef.current?.[uris[0]] || '');
    } else {
      setObservationText('');
    }
    setIsObservationModalVisible(true);
  };

  const saveObservationModal = async () => {
    if (!observationUris || observationUris.length === 0) {
      setIsObservationModalVisible(false);
      return;
    }
    const text = (observationText || '').trim();
    const next = { ...(notesRef.current || {}) };
    if (text.length === 0) {
      // remover observação das URIs alvo
      for (const u of observationUris) {
        delete next[u];
      }
    } else {
      // aplicar a mesma observação para todas URIs alvo
      for (const u of observationUris) {
        next[u] = text;
      }
    }
    notesRef.current = next;
    await updateOrderService(id, { attachments_notes: next });
    setNotes(next);
    setIsObservationModalVisible(false);
    setObservationUris([]);
    setObservationText('');
    // Fechar ações se vier de lá
    closeActions();
  };

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Ionicons name="images-outline" size={25} color="#FFFFFF" />
        </View>
        <View style={styles.headerContent}>
          <Text style={styles.title}>Evidências fotográficas</Text>
          <Text style={styles.subtitle}>Registre as condições do atendimento.</Text>
        </View>
        <View style={styles.counterBadge}>
          <Text style={styles.counterNumber}>{photos.length}</Text>
          <Text style={styles.counterLabel}>{photos.length === 1 ? 'foto' : 'fotos'}</Text>
        </View>
      </View>

      {remoteMediaStatus === 'loading' && (
        <View style={styles.syncCard}>
          <View style={styles.syncIcon}>
            <Ionicons name="cloud-download-outline" size={24} color="#0C4A8A" />
          </View>
          <View style={styles.syncContent}>
            <Text style={styles.syncTitle}>Buscando fotos sincronizadas</Text>
            <Text style={styles.syncDescription}>As fotos estão sendo carregadas com segurança.</Text>
          </View>
          <ActivityIndicator size="small" color="#0C4A8A" />
        </View>
      )}

      {remoteMediaStatus === 'error' && (
        <View style={styles.errorCard}>
          <View style={styles.errorIcon}>
            <Ionicons name="cloud-offline-outline" size={24} color="#B42318" />
          </View>
          <View style={styles.syncContent}>
            <Text style={styles.errorTitle}>Não foi possível carregar as fotos</Text>
            <Text style={styles.errorDescription} numberOfLines={2}>{remoteMediaError}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => setRemoteMediaAttempt((attempt) => attempt + 1)}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
              <Text style={styles.retryButtonText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <FlatList
        data={photos}
        keyExtractor={(item, index) => item + index}
        numColumns={3}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={remoteMediaStatus === 'loading' ? null : (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="camera-outline" size={34} color="#0C4A8A" />
            </View>
            <Text style={styles.emptyTitle}>Nenhuma foto adicionada</Text>
            <Text style={styles.emptyText}>Use a câmera ou escolha imagens da galeria para documentar o serviço.</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.photoCard}
            activeOpacity={0.8}
            onPress={() => openViewer(item)}
            onLongPress={() => openActions(item)}
          >
            <Image source={{ uri: item }} style={styles.photo} />
            {!!notes?.[item] && (
              <View style={styles.noteBadge}>
                <Ionicons name="chatbubble-ellipses" size={13} color="#FFFFFF" />
              </View>
            )}
            <View style={styles.photoMore}>
              <Ionicons name="ellipsis-horizontal" size={16} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        )}
      />

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.actionButton, styles.cameraButton]}
          onPress={() => navigation.navigate("TakePicture", { onPhotoTaken: takePhoto, id })}
          activeOpacity={0.85}
        >
          <Ionicons name="camera-outline" size={21} color="#FFFFFF" />
          <Text style={styles.cameraButtonText}>Câmera</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.galleryButton]}
          onPress={selectFromGallery}
          activeOpacity={0.85}
        >
          <Ionicons name="images-outline" size={21} color="#0C4A8A" />
          <Text style={styles.galleryButtonText}>Galeria</Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={viewerVisible}
        transparent
        animationType="fade"
        onRequestClose={closeViewer}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' }}>
          <TouchableOpacity
            onPress={closeViewer}
            activeOpacity={0.8}
            style={{
              position: 'absolute',
              top: 32,
              right: 16,
              zIndex: 2,
              paddingHorizontal: 12,
              paddingVertical: 8,
              backgroundColor: 'rgba(255,255,255,0.15)',
              borderRadius: 8
            }}
          >
            <Text style={{ color: '#fff', fontSize: 16 }}>Fechar</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
            activeOpacity={1}
            onPress={closeViewer}
            onLongPress={() => openActions(selectedPhoto)}
          >
            {selectedPhoto && (
              <Image
                source={{ uri: selectedPhoto }}
                style={{ width: '100%', height: '100%' }}
                resizeMode="contain"
              />
            )}
            {!!selectedPhoto && !!notes?.[selectedPhoto] && (
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  backgroundColor: 'rgba(0,0,0,0.5)',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14 }}>
                  {notes?.[selectedPhoto]}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </Modal>

      <BottomSheetComponent bottomSheetRef={bottomSheetRef} title="Opções">
        <View style={{ paddingVertical: 8, gap: 12 }}>
          <TouchableOpacity
            onPress={deletePhoto}
            disabled={isDeleting}
            style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            activeOpacity={0.8}
          >
            <Ionicons name="trash-outline" size={20} color="#DC2626" />
            <Text style={{ color: '#DC2626', fontSize: 16 }}>
              {isDeleting ? 'Excluindo foto...' : 'Excluir foto'}
            </Text>
          </TouchableOpacity>
          {!!(actionUri && notes?.[actionUri]) && (
            <TouchableOpacity
              onPress={deleteObservation}
              style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={20} color="#DC2626" />
              <Text style={{ color: '#DC2626', fontSize: 16 }}>Excluir observação</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => {
              if (!actionUri) return;
              openObservationForUris([actionUri]);
            }}
            style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            activeOpacity={0.8}
          >
            <Ionicons name="create-outline" size={20} color="rgba(8, 36, 129, 0.98)" />
            <Text style={{ color: '#082481', fontSize: 16 }}>Editar observação</Text>
          </TouchableOpacity>
        </View>
      </BottomSheetComponent>

      <Modal
        visible={isObservationModalVisible}
        animationType="slide"
        onRequestClose={() => setIsObservationModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <SafeAreaView style={{ flex: 1, padding: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <Text style={{ fontSize: 18, fontFamily: 'Inter-SemiBold' }}>
              {observationUris.length > 1 ? 'Observação para fotos selecionadas' : 'Observação da foto'}
            </Text>
            <TouchableOpacity onPress={() => setIsObservationModalVisible(false)} activeOpacity={0.8}>
              <Ionicons name="close-outline" size={28} color="#111827" />
            </TouchableOpacity>
          </View>
          <TextInput
            label=""
            placeholder="Digite a observação (opcional)"
            value={observationText}
            onChangeText={setObservationText}
            multiline={true}
            numberOfLines={8}
          />
          <View style={{ flex: 1 }} />
            <Button title="Salvar" onPress={saveObservationModal} />
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
