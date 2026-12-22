import * as FileSystem from 'expo-file-system/legacy';
import api from '../api/config';
import { isConnectedNetwork } from '../util/network';
import { downloadLocalFile, mapSyncItems } from '../util/syncMedia';
import { deleteLocalTechnician,getStoredTechnicians,getTechnician,getTechnicians,replaceRemoteTechnicians,saveTechnicians,upsertLocalTechnician } from '../storage/technicians';
const path=id=>`${FileSystem.documentDirectory}tenant-technicians/${id}/signature.png`;
async function exists(uri){return Boolean(uri?.startsWith('file://')&&(await FileSystem.getInfoAsync(uri)).exists);}
async function hydrate(item, cached) {
  if (!item.signature_download_url) return item;
  const localUri = path(item.id);
  if (await exists(localUri) && cached?.signature_local_updated_at === item.signature_updated_at) {
    return { ...item, signature_local_uri: localUri, signature_local_updated_at: cached.signature_local_updated_at };
  }
  await FileSystem.makeDirectoryAsync(localUri.slice(0, localUri.lastIndexOf('/')), { intermediates: true });
  await downloadLocalFile(item.signature_download_url, localUri, item.signature_size_bytes);
  return { ...item, signature_local_uri: localUri, signature_local_updated_at: item.signature_updated_at };
}
export async function getAllTechnicians({ refresh = true, strict = false } = {}) {
  const connected = await isConnectedNetwork();
  if (!connected && strict) throw new Error('Sem conexão para atualizar técnicos e assinaturas.');
  if (!connected || !refresh) return getTechnicians();
  try {
    const res = await api.get('/v1/technician');
    if (!res.data?.success) throw new Error(res.data?.message || 'Não foi possível carregar técnicos.');
    const cached = new Map((await getStoredTechnicians()).map(item => [item.id, item]));
    const results = await mapSyncItems(res.data.data || [], 3, item => {
      const local = cached.get(item.id);
      if (local?.sync === false || local?.signature_pending) return local;
      return hydrate(item, local);
    });
    const failed = results.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
    return replaceRemoteTechnicians(results.map(result => result.value));
  } catch (error) {
    if (strict) throw error;
    const local = await getTechnicians();
    if (local.length) return local;
    throw error;
  }
}
export async function saveTechnician(payload,{deferSync=false}={}){if(!payload?.name?.trim())throw new Error('O nome do técnico é obrigatório.');const local=await upsertLocalTechnician({...payload,name:payload.name.trim(),email:payload.email?.trim()||null,phone:payload.phone?.trim()||null});if(!deferSync&&await isConnectedNetwork())await syncTechnicians();return(await getTechnician(local.id))||local;}
export async function removeTechnician(id){await deleteLocalTechnician(id);if(await isConnectedNetwork())await syncTechnicians();}
export async function saveTechnicianSignature(id,sourceUri){const localUri=path(id);await FileSystem.makeDirectoryAsync(localUri.slice(0,localUri.lastIndexOf('/')),{intermediates:true});await FileSystem.copyAsync({from:sourceUri,to:localUri});await upsertLocalTechnician({id,signature_local_uri:localUri,signature_pending:true,signature_local_updated_at:new Date().toISOString()});if(await isConnectedNetwork())syncTechnicians().catch(()=>{});}
async function upload(item){const info=await FileSystem.getInfoAsync(item.signature_local_uri,{size:true});if(!info.exists)throw new Error('Assinatura não encontrada neste dispositivo.');const meta={content_type:'image/png',size_bytes:info.size};const init=await api.post(`/v1/technician/${item.id}/signature/upload-url`,meta);const file=await fetch(item.signature_local_uri);const put=await fetch(init.data.data.upload_url,{method:'PUT',headers:{'Content-Type':'image/png'},body:await file.blob()});if(!put.ok)throw new Error('Não foi possível enviar a assinatura.');const done=await api.put(`/v1/technician/${item.id}/signature/complete`,{...meta,object_key:init.data.data.object_key});if(!done.data?.success)throw new Error(done.data?.message||'Não foi possível confirmar a assinatura.');return {...item,...done.data.data,signature_local_uri:item.signature_local_uri,signature_pending:false};}
export async function syncTechnicians(){const all=await getStoredTechnicians();let next=[...all];for(const item of all.filter(x=>x.sync===false)){if(item.deleted){await api.delete(`/v1/technician/${item.id}`);next=next.filter(x=>x.id!==item.id);continue;}const res=await api.post('/v1/technician',{id:item.id,name:item.name,email:item.email,phone:item.phone});if(!res.data?.success)throw new Error(res.data?.message||'Não foi possível sincronizar técnico.');next=next.map(x=>x.id===item.id?{...item,...res.data.data,sync:true}:x);}await saveTechnicians(next);for(const item of [...next].filter(x=>x.signature_pending&&!x.deleted)){const saved=await upload(item);next=next.map(x=>x.id===item.id?{...saved,sync:true}:x);await saveTechnicians(next);}return next.filter(x=>!x.deleted);}
