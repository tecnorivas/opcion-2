/* Panel administrativo Canasta Escolar - Tecno Rivas */
const GAS_ENDPOINT = "https://script.google.com/macros/s/AKfycbyMyOfe3mGwckRtsJORVlmazWyTOOnCsNJeSMsdbc7p-WyF4vCX9u1yQY3KYm8x2cImpA/exec";
const $ = id => document.getElementById(id);
let activeRaffle = null;
let raffleWinners = [];

document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b === btn));
  $('verify-view').hidden = btn.dataset.view !== 'verify';
  $('raffle-view').hidden = btn.dataset.view !== 'raffle';
}));

function gasRequest(payload) {
  return new Promise((resolve, reject) => {
    const id = `admin_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const target = `gas_admin_${id}`;
    const frame = document.createElement('iframe'); frame.name = target; frame.hidden = true;
    const form = document.createElement('form'); form.method = 'POST'; form.action = GAS_ENDPOINT; form.target = target; form.hidden = true;
    const data = {...payload, requestId:id};
    Object.entries(data).forEach(([name,value]) => { const input=document.createElement('input'); input.type='hidden'; input.name=name; input.value=String(value ?? ''); form.appendChild(input); });
    let settled=false;
    const cleanup=()=>{window.removeEventListener('message',onMessage);frame.remove();form.remove();clearTimeout(timer);};
    const finish=(fn,value)=>{if(settled)return;settled=true;cleanup();fn(value);};
    function onMessage(ev){const d=ev.data;if(!d||d.source!=='tecnorivas-admin'||d.requestId!==id)return;let host='';try{host=new URL(ev.origin).hostname}catch(_){}if(!/(^|\.)(googleusercontent|google)\.com$/.test(host))return;finish(resolve,d);}
    window.addEventListener('message',onMessage);
    const timer=setTimeout(()=>finish(reject,new Error('El servidor no respondió. Verifica la conexión y la implementación de Apps Script.')),25000);
    document.body.append(frame,form);setTimeout(()=>form.submit(),30);
  });
}
function busy(on){$('busy').hidden=!on;}
function showResult(type,html){const el=$('verify-result');el.className=`result ${type}`;el.innerHTML=html;}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

$('verify-form').addEventListener('submit',async e=>{
  e.preventDefault();const invoice=$('invoice').value.trim();if(!invoice)return;
  busy(true);showResult('empty','Buscando en la hoja de registros…');
  try{const r=await gasRequest({action:'admin_lookup_invoice',factura:invoice});
    if(!r.ok)throw new Error(r.message||'No fue posible completar la consulta.');
    if(!r.found){showResult('error','<strong>No se encontró la factura.</strong><br>Este número no aparece en la hoja de registros.');return;}
    const x=r.record;showResult('success',`<strong>Factura encontrada y registrada</strong><dl><dt>Número de factura</dt><dd>${esc(x.factura)}</dd><dt>Cédula</dt><dd>${esc(x.cedula)}</dd><dt>Fecha de registro</dt><dd>${esc(x.fecha)}</dd><dt>Total registrado</dt><dd>C$ ${esc(x.total)}</dd><dt>Estado</dt><dd>Registro encontrado</dd></dl>`);
  }catch(err){showResult('error',`<strong>Error de consulta</strong><br>${esc(err.message)}`);}finally{busy(false);}
});


// CREAR NUEVA TÓMBOLA
$('start-raffle').addEventListener('click', () => {
  const name = $('raffle-name').value.trim();

  if (!name) {
    $('raffle-name').focus();
    $('raffle-status').textContent =
      'Escribe el nombre de esta tómbola antes de crearla.';
    return;
  }

  activeRaffle = {
    id: `TR-${Date.now()}-${Math.random().toString(36).slice(2,7).toUpperCase()}`,
    name
  };

  raffleWinners = [];
  $('winner-list').innerHTML = '';

  // Deshabilitar crear y habilitar sortear
  $('start-raffle').disabled = true;
  $('draw-winners').disabled = false;

  $('raffle-status').textContent =
    `Tómbola activa: ${name}. Ya puedes sortear los ganadores.`;
});

// SORTEAR GANADORES
$('draw-winners').addEventListener('click', async () => {
  if (!activeRaffle) return;

  const count = Number($('winner-count').value);

  if (!Number.isInteger(count) || count < 1 || count > 100) {
    $('raffle-status').textContent =
      'Indica una cantidad de ganadores entre 1 y 100.';
    return;
  }

  busy(true);
  $('draw-winners').disabled = true;

  try {
    const r = await gasRequest({
      action: 'admin_draw_winners',
      raffleId: activeRaffle.id,
      raffleName: activeRaffle.name,
      count
    });

    if (!r.ok) {
      throw new Error(r.message || 'No se pudo realizar el sorteo.');
    }

    raffleWinners.push(...(r.winners || []));
    renderWinners();

    $('raffle-status').textContent = r.winners?.length
      ? `Se seleccionaron ${r.winners.length} ganador(es). Participaciones disponibles restantes: ${r.remaining ?? '—'}.`
      : 'No hay más participantes elegibles para esta tómbola.';

    // Si ya no quedan participantes, deshabilitar sortear
    if (!r.winners?.length || r.remaining === 0) {
      $('draw-winners').disabled = true;
    }

  } catch (err) {
    $('raffle-status').textContent = `Error: ${err.message}`;
    $('draw-winners').disabled = false;

    } finally {
    busy(false);
  }

  // Habilitar crear nueva tómbola al terminar la búsqueda
  $('start-raffle').disabled = false;
});

function renderWinners() {
  $('winner-list').innerHTML = raffleWinners.map((w, i) => `
    <article class="winner-card">
      <div class="winner-number">${i + 1}</div>
      <div>
        <h3>Ganador ${i + 1}</h3>
        <p><strong>Cédula:</strong> ${esc(w.cedula)}</p>
        <p><strong>Teléfono:</strong> ${esc(w.telefono || 'No disponible')}</p>
        <p><strong>Factura:</strong> ${esc(w.factura)}</p>
        <p><strong>Total:</strong> C$ ${esc(w.total)}</p>
        <p><strong>Fecha:</strong> ${esc(w.fecha)}</p>
      </div>
    </article>
  `).join('');
}

