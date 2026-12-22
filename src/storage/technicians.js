import AsyncStorage from '@react-native-async-storage/async-storage';
import uuid from 'react-native-uuid';
const KEY='@tenant_technicians';
export async function getStoredTechnicians(){const value=await AsyncStorage.getItem(KEY);return value?JSON.parse(value):[];}
export async function getTechnicians(){return (await getStoredTechnicians()).filter(item=>!item.deleted);}
export async function getTechnician(id){return (await getTechnicians()).find(item=>item.id===id)||null;}
export async function saveTechnicians(items){await AsyncStorage.setItem(KEY,JSON.stringify(items));return items;}
export async function upsertLocalTechnician(fields){const list=await getStoredTechnicians();const id=fields.id||String(uuid.v4());const current=list.find(x=>x.id===id)||{};const next={...current,...fields,id,deleted:false,sync:false,updated_at:new Date().toISOString()};await saveTechnicians(current.id?list.map(x=>x.id===id?next:x):[...list,next]);return next;}
export async function deleteLocalTechnician(id){await saveTechnicians((await getStoredTechnicians()).map(x=>x.id===id?{...x,deleted:true,sync:false}:x));}
export async function replaceRemoteTechnicians(remote){const local=await getStoredTechnicians();const pending=local.filter(x=>x.sync===false||x.signature_pending);const ids=new Set(pending.map(x=>x.id));const server=remote.filter(x=>!ids.has(x.id)).map(x=>({...x,sync:true,deleted:false}));await saveTechnicians([...server,...pending]);return [...server,...pending].filter(x=>!x.deleted);}
