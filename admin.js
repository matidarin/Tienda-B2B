// Configura tus credenciales de Supabase aquí
const SUPABASE_URL = 'https://sizbsnrpbfrkqqwidliw.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpemJzbnJwYmZya3Fxd2lkbGl3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTMyMDgxODcsImV4cCI6MjA2ODc4NDE4N30.3DQw5c8OBW3Svz-YnVwdeyNNorh8F2BYrqYkBfiBCF4';
const TABLE = 'precios_articulos'; // Cambia si tu tabla tiene otro nombre

// --- LOGIN Y CONTROL DE ACCESO ---
function mostrarLogin() {
  document.getElementById('login-container').style.display = 'block';
  document.getElementById('dashboard').style.display = 'none';
  document.getElementById('logoutBtn').style.display = 'none';
}
function mostrarDashboard() {
  document.getElementById('login-container').style.display = 'none';
  document.getElementById('dashboard').style.display = 'block';
  document.getElementById('logoutBtn').style.display = 'inline-block';
  cargarDashboard();
}

function checkAuth() {
  if (localStorage.getItem('b2b_supervisor')) {
    mostrarDashboard();
  } else {
    mostrarLogin();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Configurar credenciales del supervisor
  if (!localStorage.getItem('b2b_supervisor_email')) {
    localStorage.setItem('b2b_supervisor_email', 'matidarin@gmail.com');
    localStorage.setItem('b2b_supervisor_password', 'Supervisor123!');
  }
  
  checkAuth();

  // Login visual (igual que login.html)
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.onsubmit = function(e) {
      e.preventDefault();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const supervisorEmail = localStorage.getItem('b2b_supervisor_email');
      const supervisorPassword = localStorage.getItem('b2b_supervisor_password');
      const msg = document.getElementById('msg');
      if (email === supervisorEmail && password === supervisorPassword) {
        localStorage.setItem('b2b_supervisor', email);
        mostrarDashboard();
      } else {
        msg.textContent = 'Email o contraseña incorrectos';
        msg.classList.add('active');
      }
    };
    // Mostrar/ocultar contraseña
    document.getElementById('togglePassword').onclick = function() {
      const input = document.getElementById('password');
      const icon = this.querySelector('i');
      if (input.type === 'password') {
        input.type = 'text';
        icon.classList.remove('bi-eye');
        icon.classList.add('bi-eye-slash');
      } else {
        input.type = 'password';
        icon.classList.remove('bi-eye-slash');
        icon.classList.add('bi-eye');
      }
    };
  }
  // Logout
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.onclick = function() {
      localStorage.removeItem('b2b_supervisor');
      mostrarLogin();
    };
  }
});

// --- DASHBOARD DE DESCUENTOS ---
async function fetchArticulos() {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE}?select=*&cod_lista_de_precios=eq.10&precio=gte.3`, {
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`
    }
  });
  return await res.json();
}

async function updatePrecio(cod_articu, nuevoPrecio) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE}?cod_articu=eq.${encodeURIComponent(cod_articu)}`, {
    method: 'PATCH',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ 
      precio: nuevoPrecio,
      fecha_de_ultima_modificacion: new Date().toISOString()
    })
  });
  return res.ok;
}

async function updateDescripcion(cod_articu, nuevaDescripcion) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE}?cod_articu=eq.${encodeURIComponent(cod_articu)}`, {
    method: 'PATCH',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ 
      descripcion: nuevaDescripcion,
      fecha_de_ultima_modificacion: new Date().toISOString()
    })
  });
  return res.ok;
}

async function cargarDashboard() {
  const articulos = await fetchArticulos();
  const tbody = document.querySelector('#tabla-articulos tbody');
  tbody.innerHTML = '';
  articulos.forEach(art => {
    let rawId = String(art.cod_articulo || art.id || '');
    let nombre = art.descripcion || art.desc_adicional || art.sinonimo || '';
    let precio = art.precio || 0;
    let listaPrecios = art.lista_de_precios || '';
    let moneda = art.moneda || 'ARS';
    let incluyeIva = art.incluye_iva || false;
    let incluyeImpuestos = art.incluye_impuestos_internos || false;
    
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${rawId}</td>
      <td>${nombre}</td>
      <td>${precio.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
      <td>${listaPrecios}</td>
      <td>${moneda}</td>
      <td>${incluyeIva ? 'Sí' : 'No'}</td>
      <td>${incluyeImpuestos ? 'Sí' : 'No'}</td>
      <td><input type="number" min="0" step="0.01" value="${precio}" id="precio-${rawId}" class="form-control" style="max-width:90px;"></td>
      <td><input type="text" value="${nombre}" id="descripcion-${rawId}" class="form-control" style="max-width:150px;"></td>
      <td><button class="btn btn-modern btn-sm" onclick="guardarPrecioYDescripcion('${rawId}')">Guardar</button></td>
    `;
    tbody.appendChild(tr);
  });
}
window.guardarPrecioYDescripcion = async function(rawId) {
  const inputPrecio = document.getElementById(`precio-${rawId}`);
  const inputDescripcion = document.getElementById(`descripcion-${rawId}`);
  const nuevoPrecio = parseFloat(inputPrecio.value);
  const nuevaDescripcion = inputDescripcion.value.trim();
  
  if (isNaN(nuevoPrecio) || nuevoPrecio < 0) {
    alert('El precio debe ser un número válido mayor o igual a 0');
    return;
  }
  
  if (!nuevaDescripcion) {
    alert('La descripción no puede estar vacía');
    return;
  }
  
  const okPrecio = await updatePrecio(rawId, nuevoPrecio);
  const okDescripcion = await updateDescripcion(rawId, nuevaDescripcion);
  
  if (okPrecio && okDescripcion) {
    inputPrecio.classList.remove('is-invalid');
    inputPrecio.classList.add('is-valid');
    inputDescripcion.classList.remove('is-invalid');
    inputDescripcion.classList.add('is-valid');
    setTimeout(() => {
      inputPrecio.classList.remove('is-valid');
      inputDescripcion.classList.remove('is-valid');
    }, 1200);
  } else {
    inputPrecio.classList.add('is-invalid');
    inputDescripcion.classList.add('is-invalid');
    setTimeout(() => {
      inputPrecio.classList.remove('is-invalid');
      inputDescripcion.classList.remove('is-invalid');
    }, 1200);
    alert('Error al actualizar precio o descripción');
  }
} 