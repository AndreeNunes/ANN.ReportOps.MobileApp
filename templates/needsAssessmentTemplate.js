const escape = value => String(value ?? 'N/A').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

const SUPPLIES = [
  ['air_filter', 'Filtro de ar'], ['oil_filter', 'Filtro de óleo'],
  ['air_oil_separator', 'Separador ar/óleo'], ['pre_coalescing', 'Coalescente pré'],
  ['post_coalescing', 'Coalescente pós'], ['belts', 'Correias'], ['hoses', 'Mangueiras'],
];
const PLATES = [
  ['compressor_nameplate', 'Plaqueta do compressor'],
  ['dryer_nameplate', 'Plaqueta do secador'],
  ['motor_nameplate', 'Plaqueta do motor'],
  ['lubrication_nameplate', 'Plaqueta de lubrificação'],
  ['unit_nameplate', 'Plaqueta da unidade'],
];

export function needsAssessmentTemplate(dto) {
  const photos = dto.photos || [];
  const groupPhotos = (group) => {
    const selected = photos.filter(item => item.group === group);
    if (!selected.length) return '<p class="empty">Nenhuma foto anexada.</p>';
    return `<div class="photos">${selected.map((item, index) => `
      <div class="photo"><img src="${escape(item.localUri)}" />
      <div class="caption">Foto ${index + 1}${item.note ? ` - ${escape(item.note)}` : ''}</div></div>
    `).join('')}</div>`;
  };
  const equip = dto.equipament || {};
  const value = (label, field) => `<td><span class="field-label">${label}</span><span class="field-value">${escape(field || 'Não informado')}</span></td>`;
  const date = new Date().toLocaleDateString('pt-BR'); const status = value => value === true ? '<span class="status status-yes">Sim</span>' : value === false ? '<span class="status status-no">Não</span>' : '<span class="status status-na">Não informado</span>';
  const plateTable = PLATES.map(([key, title]) => {
    const count = photos.filter(item => item.group === key).length;
    return `<tr><td>${escape(title)}</td><td>${count ? `<span class="status status-photo">${count} ${count === 1 ? 'foto' : 'fotos'}</span>` : '<span class="status status-na">Sem foto</span>'}</td></tr>`;
  }).join('');
  const platePhotos = PLATES.filter(([key]) => photos.some(item => item.group === key))
    .map(([key, title]) => `<div class="subsection">${escape(title)}</div>${groupPhotos(key)}`).join('');
  const supplyPhotos = SUPPLIES.filter(([key]) => dto[key] === true)
    .map(([key, title]) => `<div class="subsection">${escape(title)} - Fotos</div>${groupPhotos(key)}`).join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" />
  <style>
    @page{size:A4;margin:13mm}
    :root{--navy:#092864;--blue:#0c4da2;--sky:#eaf3ff;--ink:#16253b;--muted:#637188;--line:#dce5f1;--green:#137a5b;--red:#b33a43}*{box-sizing:border-box}body{font:10.5px/1.45 Arial,sans-serif;color:var(--ink);margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed}td{vertical-align:middle;overflow-wrap:anywhere}
    .header{height:92px;background:var(--navy);border-radius:10px 10px 0 0;color:#fff;overflow:hidden}.logo{width:19%;background:#fff;text-align:center;padding:10px;border-radius:10px 0 0 0}
    .logo img{max-width:78px;max-height:62px;object-fit:contain}.title{padding:14px 19px 13px;text-align:left}.eyebrow{display:block;color:#a9cbff;font-size:8px;font-weight:bold;letter-spacing:1.2px;margin-bottom:6px;text-transform:uppercase}.title-main{display:block;font-size:19px;font-weight:bold;letter-spacing:.2px;line-height:1.1;text-transform:uppercase}.title-sub{display:block;color:#cfddf4;font-size:9px;margin-top:6px}
    .ident{border:1px solid var(--line);border-top:0;border-radius:0 0 10px 10px;overflow:hidden;margin-bottom:16px}.ident td{padding:10px 12px;background:#fff;border-right:1px solid var(--line);height:48px}.ident td:last-child{border-right:0}.index{width:11%;background:var(--sky)!important;color:var(--blue);font-size:17px;font-weight:bold;text-align:center}.company{width:65%;font-size:12px;font-weight:bold}.company span,.date span{display:block;color:var(--muted);font-size:8px;font-weight:bold;letter-spacing:.7px;margin-bottom:3px;text-transform:uppercase}.date{width:24%;color:var(--navy);font-weight:bold;text-align:left}
    .equip{border:1px solid var(--line);border-radius:10px;overflow:hidden;margin-bottom:16px}.equip td{width:50%;background:#fff;border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:9px 12px;min-height:47px}.equip tr:nth-child(even) td{background:#fbfcff}.equip td:nth-child(2n){border-right:0}.equip tr:last-child td{border-bottom:0}.field-label{color:var(--muted);display:block;font-size:8px;font-weight:bold;letter-spacing:.55px;margin-bottom:3px;text-transform:uppercase}.field-value{color:var(--ink);display:block;font-size:10.5px;font-weight:bold}
    .section{background:var(--navy);border-radius:7px;color:#fff;font-size:10px;font-weight:bold;letter-spacing:.65px;margin:17px 0 8px;padding:8px 12px;text-align:left;text-transform:uppercase;page-break-after:avoid}.section:before{background:#4ba2ff;border-radius:5px;content:"";display:inline-block;height:13px;margin:0 8px -2px 0;width:4px}.section-break{break-before:page;page-break-before:always}
    .subsection{background:var(--sky);border:1px solid #cfe0f5;border-radius:7px;color:var(--navy);font-size:10px;font-weight:bold;margin:12px 0 7px;padding:7px 10px;page-break-after:avoid}
    .answers{border:1px solid var(--line);border-radius:9px;overflow:hidden}.answers td{background:#fff;border-bottom:1px solid var(--line);padding:9px 11px}.answers tr:nth-child(even) td{background:#fbfcff}.answers tr:last-child td{border-bottom:0}.answers td:first-child{color:#2d3e57;font-weight:bold}.answers td:last-child{width:28%;padding-right:10px;text-align:right}.status{border-radius:999px;display:inline-block;font-size:8.5px;font-weight:bold;min-width:68px;padding:4px 7px;text-align:center}.status-yes{background:#e4f5ed;color:var(--green)}.status-no{background:#feebec;color:var(--red)}.status-na{background:#eef2f7;color:#69778a}.status-photo{background:#e5f0ff;color:var(--blue)}
    .empty{background:#fafbfd;border:1px dashed #b9c8dc;border-radius:8px;color:var(--muted);font-size:10px;margin:0 0 11px;padding:18px;text-align:center}.empty:before{color:#8ca2bf;content:"Sem registros fotográficos";display:block;font-size:9px;font-weight:bold;letter-spacing:.5px;margin-bottom:3px;text-transform:uppercase}
    .photos{width:100%;margin:8px 0 12px}.photo{background:#fff;border:1px solid var(--line);border-radius:8px;display:inline-block;margin:0 .7% 10px;overflow:hidden;padding:6px;vertical-align:top;width:48.3%;page-break-inside:avoid}
    .photo img{background:#f4f6f9;border-radius:4px;height:165px;object-fit:contain;width:100%}.caption{border-top:1px solid var(--line);color:var(--muted);font-size:8.5px;margin-top:6px;overflow-wrap:anywhere;padding:5px 2px 0}
    .note{background:#fffdf6;border-left:4px solid #d99b2a;border-radius:4px;color:#594617;margin:0 0 9px;padding:8px 10px;white-space:pre-wrap}.footer{border-top:1px solid var(--line);color:var(--muted);font-size:8.5px;margin-top:24px;padding-top:8px;text-align:right}.footer strong{color:var(--navy)}
  </style></head><body>
    <table class="header"><tr><td class="logo"><img src="${escape(dto.logo)}" /></td><td class="title"><span class="eyebrow">Relatório técnico</span><span class="title-main">Levantamento de necessidade</span><span class="title-sub">Diagnóstico e identificação do equipamento</span></td></tr></table>
    <table class="ident"><tr><td class="index">01</td><td class="company"><span>Empresa</span>${escape(dto.company?.name)}</td><td class="date"><span>Data de emissão</span>${date}</td></tr></table>
    <table class="equip"><tr>${value('Equipamento', equip.name)}${value('Número de série', equip.serial_number)}</tr>
      <tr>${value('Data de fabricação', equip.manufacture_date)}${value('Modelo da unidade compressora', equip.compressor_unit_model)}</tr>
      <tr>${value('Marca e modelo do inversor/soft', equip.inverter_softstarter_brand_model)}${value('Modelo de IHM', equip.ihm_model)}</tr>
      <tr>${value('Pressão de trabalho', equip.working_pressure)}${value('Modelo do filtro coalescente', equip.coalescing_filter_model)}</tr>
      <tr>${value('Dados de lubrificação do motor', equip.motor_lubrication_data)}${value('Tensão de alimentação', equip.supply_voltage)}</tr>
      <tr>${value('Tensão de comando', equip.control_voltage)}${value('Tensão da solenóide de admissão', equip.intake_solenoid_voltage)}</tr></table>
    <div class="section">IDENTIFICAÇÃO DO COMPRESSOR EXTERNO</div>
    ${dto.external_compressor_notes ? `<div class="note">${escape(dto.external_compressor_notes)}</div>` : ''}${groupPhotos('external_compressor')}
    <div class="section">IDENTIFICAÇÃO DO COMPRESSOR INTERNO</div>
    ${dto.internal_compressor_notes ? `<div class="note">${escape(dto.internal_compressor_notes)}</div>` : ''}${groupPhotos('internal_compressor')}
    <div class="section section-break">IDENTIFICAÇÃO DE INSUMOS</div>
    <table class="answers">${SUPPLIES.map(([key, title]) => `<tr><td>${escape(title)}</td><td>${status(dto[key])}</td></tr>`).join('')}</table>
    ${supplyPhotos}
    <div class="section">IDENTIFICAÇÃO DE PLAQUETAS</div><table class="answers">${plateTable}</table>${platePhotos}
    <div class="footer"><strong>Levantamento de necessidade</strong> &nbsp;|&nbsp; Documento emitido em ${date}</div>
  </body></html>`;
}
