// ===== VARIABLES GLOBALES =====
let productos = [];
let cart = {};
let filtrosActivos = {
    marca: '',
    categoria: '',
    familia: ''
};
let switchStates = {}; // Para almacenar el estado de cada switch (unidad/bulto)

// ===== CONFIGURACIÓN SUPABASE =====
const supabaseUrl = 'https://sizbsnrpbfrkqqwidliw.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpemJzbnJwYmZya3Fxd2lkbGl3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTMyMDgxODcsImV4cCI6MjA2ODc4NDE4N30.3DQw5c8OBW3Svz-YnVwdeyNNorh8F2BYrqYkBfiBCF4';
let supabase;

// ===== INICIALIZACIÓN =====
document.addEventListener('DOMContentLoaded', function() {
    console.log('Inicializando aplicación...');
    inicializarApp();
});

async function inicializarApp() {
    try {
        // Inicializar Supabase
        if (typeof window.supabase !== 'undefined') {
            supabase = window.supabase.createClient(supabaseUrl, supabaseKey);
        } else {
            console.warn('Supabase no está disponible, usando datos de ejemplo');
        }
        
        // Inicializar AuthManager
        if (typeof window.AuthManager !== 'undefined') {
            window.authManager = new window.AuthManager();
            // Esperar a que se inicialice el AuthManager
            await new Promise(resolve => setTimeout(resolve, 1000));
        } else {
            console.warn('AuthManager no está disponible');
        }
        
        // Cargar productos
        await cargarProductos();
        
        // Inicializar componentes
        inicializarEventListeners();
        cargarPerfilUsuario();
        
        console.log('Aplicación inicializada correctamente');
    } catch (error) {
        console.error('Error al inicializar la aplicación:', error);
    }
}

// ===== CARGA DE PRODUCTOS =====
async function cargarProductos() {
    try {
        if (supabase) {
            // Hacer JOIN entre precios_articulos_extendida y precios_articulos para obtener toda la información
            // Primero obtenemos los datos de la tabla extendida
            const { data: dataExtendida, error: errorExtendida } = await supabase
                .from('precios_articulos_extendida')
                .select('*')
                .eq('cod_lista_de_precios', 10)
                .gte('precio', 3)
                .order('cod_articulo', { ascending: true });
            
            if (errorExtendida) {
                console.error('Error al obtener productos de tabla extendida:', errorExtendida);
                productos = obtenerProductosEjemplo();
            } else {
                console.log('Datos de tabla extendida obtenidos:', dataExtendida.length, 'productos');
                
                // Ahora obtenemos los datos de la tabla original para el campo desc_adicional
                const { data: dataOriginal, error: errorOriginal } = await supabase
                    .from('precios_articulos')
                    .select('cod_articulo, desc_adicional')
                    .eq('cod_lista_de_precios', 10)
                    .gte('precio', 3);
                
                if (errorOriginal) {
                    console.error('Error al obtener desc_adicional:', errorOriginal);
                }
                
                // Obtener datos de stock desde la vista consolidada
                const { data: stockData, error: stockError } = await supabase
                    .from('stock_consolidado')
                    .select('cod_articulo, stock_total');
                
                if (stockError) {
                    console.error('Error al obtener datos de stock:', stockError);
                }
                
                // Crear un mapa de cod_articulo -> desc_adicional para hacer el JOIN
                const descAdicionalMap = {};
                if (dataOriginal) {
                    dataOriginal.forEach(item => {
                        descAdicionalMap[item.cod_articulo] = item.desc_adicional;
                    });
                }
                
                // Crear un mapa de cod_articulo -> stock_total
                const stockMap = {};
                if (stockData) {
                    stockData.forEach(item => {
                        stockMap[item.cod_articulo] = item.stock_total || 0;
                    });
                }
                
                // Combinar los datos de todas las tablas
                const datosCombinados = dataExtendida.map(item => ({
                    ...item,
                    desc_adicional: descAdicionalMap[item.cod_articulo] || item.desc_adicional || '',
                    stock_total: stockMap[item.cod_articulo] || 0
                }));
                
                console.log('Datos combinados (primeros 3 productos):', datosCombinados.slice(0, 3));
                console.log('Campos disponibles en el primer producto:', datosCombinados.length > 0 ? Object.keys(datosCombinados[0]) : 'No hay datos');
                
                productos = procesarProductos(datosCombinados);
                
                // Debug: mostrar información de extracción de unidades por bulto
                if (datosCombinados.length > 0) {
                    console.log('Ejemplo de desc_adicional del primer producto:', datosCombinados[0].desc_adicional);
                }
            }
        } else {
            productos = obtenerProductosEjemplo();
        }
        
        renderProductos(productos);
        cargarFiltros();
        
    } catch (error) {
        console.error('Error al cargar productos:', error);
        productos = obtenerProductosEjemplo();
        renderProductos(productos);
    }
}

function procesarProductos(data) {
    return data.map(p => {
        // Extraer unidades por bulto del desc_adicional
        let unidadesPorBulto = 1; // Valor por defecto
        if (p.desc_adicional && p.desc_adicional.length > 0) {
            // Extraer a partir del tercer carácter como mencionaste
            const textoDesdeTercerCaracter = p.desc_adicional.substring(2);
            
            // Buscar números en el texto desde el tercer carácter
            const match = textoDesdeTercerCaracter.match(/(\d+)/);
            if (match) {
                unidadesPorBulto = parseInt(match[1]);
            } else {
                // Fallback: buscar cualquier número en todo el texto
                const fallbackMatch = p.desc_adicional.match(/(\d+)/);
                if (fallbackMatch) {
                    unidadesPorBulto = parseInt(fallbackMatch[1]);
                }
            }
            
            // Debug: mostrar información de extracción de unidades por bulto
            console.log('Procesando producto:', {
                cod_articulo: p.cod_articulo,
                descripcion: p.descripcion,
                desc_adicional: p.desc_adicional,
                textoDesdeTercerCaracter: textoDesdeTercerCaracter,
                match: match,
                unidadesPorBulto: unidadesPorBulto
            });
        }
        
        const producto = {
            id: String(p.cod_articulo || p.id).replace(/[^a-zA-Z0-9_]/g, '_') + '_' + String(p.variante || 'unidad').toLowerCase(),
            nombre: p.descripcion || p.desc_adicional || p.sinonimo || 'Producto',
            precio: Number(parseFloat(p.precio || 0).toFixed(2)),
            marca: p.marca || 'Sin marca', // Usar la columna marca de la tabla extendida
            categoria: p.categoria || 'Sin categoría', // Usar la columna categoria de la tabla extendida
            familia: p.familia || 'Sin familia', // Usar la columna familia de la tabla extendida
            imagen: p.imagen || obtenerImagenProducto({ codArticulo: p.cod_articulo }),
            descuento: Number(parseFloat(p.descuento_lista_10 || 0).toFixed(2)), // Usar descuento_lista_10 de la tabla extendida
            unidadesPorBulto: unidadesPorBulto, // Extraído del desc_adicional
            variantes: p.variante || 'unidad', // Usar la columna variante de la tabla extendida
            codListaPrecios: p.cod_lista_de_precios,
            listaPrecios: p.lista_de_precios,
            moneda: p.moneda || 'ARS',
            incluyeImpuestos: p.incluye_impuestos_internos || false,
            incluyeIva: p.incluye_iva || false,
            fechaModificacion: p.fecha_de_ultima_modificacion,
            desc_adicional: p.desc_adicional || '', // Agregar el campo desc_adicional
            stock_total: Number(p.stock_total || 0) // Agregar el campo stock_total
        };
        
        return producto;
    });
}

function obtenerProductosEjemplo() {
    return [
        {
            id: 'prod_1',
            nombre: 'Producto Ejemplo 1',
            precio: 1500,
            marca: 'Marca A',
            categoria: 'Categoría 1',
            familia: 'Familia 1',
            imagen: 'https://via.placeholder.com/300x300?text=Producto+1',
            descuento: 10,
            unidadesPorBulto: 12,
            variantes: 'ambos',
            desc_adicional: 'ABProducto Ejemplo 1',
            stock_total: 50
        },
        {
            id: 'prod_2',
            nombre: 'Producto Ejemplo 2',
            precio: 2500,
            marca: 'Marca B',
            categoria: 'Categoría 2',
            familia: 'Familia 2',
            imagen: 'https://via.placeholder.com/300x300?text=Producto+2',
            descuento: 0,
            unidadesPorBulto: 6,
            variantes: 'Unidad',
            desc_adicional: 'CDProducto Ejemplo 2',
            stock_total: 0
        },
        {
            id: 'prod_3',
            nombre: 'Producto Ejemplo 3',
            precio: 800,
            marca: 'Marca A',
            categoria: 'Categoría 1',
            familia: 'Familia 1',
            imagen: 'https://via.placeholder.com/300x300?text=Producto+3',
            descuento: 15,
            unidadesPorBulto: 24,
            variantes: 'Bulto',
            desc_adicional: 'EFProducto Ejemplo 3',
            stock_total: 8
        }
    ];
}

function obtenerImagenProducto({ imagen, codArticulo, tam = 300 }) {
  if (imagen) return imagen;
    
    if (codArticulo) {
  const baseImg = "https://sizbsnrpbfrkqqwidliw.supabase.co/storage/v1/object/public/fotos/";
        const codigoLimpio = String(codArticulo).replace(/\D/g, '').substring(0, 9);
        return `${baseImg}${codigoLimpio}.jpg`;
    }
    
    return `https://via.placeholder.com/${tam}x${tam}?text=Sin+imagen`;
}

// ===== RENDERIZADO DE PRODUCTOS =====
function renderProductos(productosAMostrar) {
    const grid = document.getElementById('productosGrid');
    if (!grid) {
        console.error('No se encontró el contenedor de productos');
    return;
  }

    grid.innerHTML = '';
    
    if (productosAMostrar.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
                <h3>No se encontraron productos</h3>
                <p>Intenta ajustar los filtros o la búsqueda</p>
            </div>
        `;
        return;
    }
    
    // Ordenar productos por ID por defecto
    const productosOrdenados = [...productosAMostrar].sort((a, b) => a.id - b.id);
    
    productosOrdenados.forEach(producto => {
        const card = crearProductoCard(producto);
        grid.appendChild(card);
        
        // Inicializar estado visual del switch
        setTimeout(() => {
            inicializarSwitchVisual(producto.id);
            // Inicializar badge de descuento
            const esBulto = switchStates[producto.id] !== undefined ? switchStates[producto.id] : true;
            actualizarBadgeDescuento(producto.id, esBulto);
        }, 10);
    });
}

function inicializarSwitchVisual(productoId) {
    const switchElement = document.getElementById(`switch-${productoId}`);
    const labelUnidad = document.getElementById(`label-unidad-${productoId}`);
    const labelBulto = document.getElementById(`label-bulto-${productoId}`);
    
    if (!switchElement || !labelUnidad || !labelBulto) return;
    
    // Obtener información del producto
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;
    
    // Determinar el tipo de variante del producto
    const variante = producto.variantes || 'unidad';
    const soloBulto = variante === 'Bulto';
    const soloUnidad = variante === 'Unidad';
    const ambosTipos = variante === 'ambos' || variante === 'Ambos';
    
    // Usar el estado actual del switch, o determinar el valor por defecto basado en la variante
    let isBulto;
    if (switchStates[productoId] !== undefined) {
        isBulto = switchStates[productoId];
    } else {
        // Determinar valor por defecto basado en la variante
        if (soloBulto) {
            isBulto = true;
        } else if (soloUnidad) {
            isBulto = false;
        } else {
            isBulto = true; // Por defecto bulto para ambos tipos
        }
        // Actualizar el estado del switch
        switchStates[productoId] = isBulto;
    }
    
    // Debug: mostrar información de inicialización visual del switch (solo si hay problemas)
    if (variante === 'Bulto' || variante === 'Unidad') {
        console.log('Switch visual inicializado:', {
            productoId,
            variante,
            switchState: switchStates[productoId],
            isBulto
        });
    }
    
    // Configurar estado visual del switch
    if (isBulto) {
        switchElement.classList.add('active');
        labelUnidad.classList.remove('active');
        labelBulto.classList.add('active');
    } else {
        switchElement.classList.remove('active');
        labelUnidad.classList.add('active');
        labelBulto.classList.remove('active');
    }
    
    // Aplicar clases de deshabilitado según la variante
    if (soloBulto) {
        switchElement.classList.add('disabled');
        labelUnidad.classList.add('disabled');
        labelBulto.classList.remove('disabled');
    } else if (soloUnidad) {
        switchElement.classList.add('disabled');
        labelUnidad.classList.remove('disabled');
        labelBulto.classList.add('disabled');
    } else {
        // Ambos tipos - switch habilitado
        switchElement.classList.remove('disabled');
        labelUnidad.classList.remove('disabled');
        labelBulto.classList.remove('disabled');
    }
}

function crearProductoCard(producto) {
    const card = document.createElement('div');
    card.className = 'producto-card';
    card.dataset.productId = producto.id;
    
    // El display siempre inicia en 1, independiente del carrito
    const cantidadAMostrar = 1;
    
    // Determinar el tipo de variante del producto
    const variante = producto.variantes || 'unidad';
    const soloBulto = variante === 'Bulto';
    const soloUnidad = variante === 'Unidad';
    const ambosTipos = variante === 'ambos' || variante === 'Ambos';
    
    // Inicializar el switch según la variante
    if (switchStates[producto.id] === undefined) {
        if (soloBulto) {
            switchStates[producto.id] = true; // Forzar bulto
        } else if (soloUnidad) {
            switchStates[producto.id] = false; // Forzar unidad
        } else {
            switchStates[producto.id] = true; // Por defecto bulto para ambos tipos
        }
    }
    
    // Forzar estado según variante
    if (soloBulto) {
        switchStates[producto.id] = true;
    } else if (soloUnidad) {
        switchStates[producto.id] = false;
    }
    
    // Debug: mostrar información de inicialización del switch (solo si hay problemas)
    if (producto.variantes === 'Bulto' || producto.variantes === 'Unidad') {
        console.log('Producto inicializado:', {
            id: producto.id,
            nombre: producto.nombre,
            variante: producto.variantes,
            switchState: switchStates[producto.id]
        });
    }
    
    // Calcular precio inicial según el estado del switch
    const esBulto = switchStates[producto.id];
    let precioMostrar = producto.precio;
    let precioOriginal = producto.precio;
    let tieneDescuento = false;
    
    if (esBulto && producto.unidadesPorBulto > 1) {
        precioOriginal = producto.precio; // Precio unitario original (sin descuento)
        
        if (producto.descuento && producto.descuento > 0) {
            precioMostrar = (producto.precio * producto.unidadesPorBulto * (1 - producto.descuento / 100)) / producto.unidadesPorBulto;
            tieneDescuento = true;
        } else {
            precioMostrar = producto.precio; // Precio unitario normal
        }
    } else {
        precioMostrar = producto.precio;
        precioOriginal = producto.precio;
    }
    
    // Determinar el estado del stock
    const stockDisponible = producto.stock_total || 0;
    const tieneStock = stockDisponible > 0;
    const stockBajo = stockDisponible > 0 && stockDisponible <= 10;
    
    // Clase CSS para el indicador de stock
    let stockClass = 'stock-indicator';
    if (!tieneStock) {
        stockClass += ' stock-agotado';
    } else if (stockBajo) {
        stockClass += ' stock-bajo';
    } else {
        stockClass += ' stock-disponible';
    }
    
    // Texto del indicador de stock
    let stockText = '';
    if (!tieneStock) {
        stockText = 'Sin stock';
    } else if (stockBajo) {
        stockText = `${stockDisponible}`;
    } else {
        stockText = 'Disponible';
    }
    
    // Mostrar información de stock en el tooltip o texto adicional
    const stockInfo = tieneStock ? `${stockDisponible} unidades disponibles` : 'Producto agotado';
    
    card.innerHTML = `
                    <div class="producto-imagen">
                <img src="${producto.imagen}" alt="${producto.nombre}" 
                     onerror="this.src='https://via.placeholder.com/300x300?text=Error+imagen'">
                ${tieneDescuento ? `<span class="descuento-badge">-${producto.descuento}%</span>` : ''}
                <div class="${stockClass}" title="${stockInfo}">${stockText}</div>
            </div>
        <div class="producto-info">
            <h3 class="producto-nombre">${producto.nombre}</h3>
            <p class="producto-marca">${producto.marca}</p>
            <div class="producto-precio">
                <span class="precio-original ${tieneDescuento ? '' : 'precio-original-hidden'}">${tieneDescuento ? `$${precioOriginal.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}` : '&nbsp;'}</span>
                <span class="precio-final">$${precioMostrar.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                <span class="precio-unitario-texto">Precio unitario</span>
            </div>
            
            <!-- Switch iOS para Unidad/Bulto -->
            <div class="switch-container ${soloBulto || soloUnidad ? 'solo-tipo' : ''}">
                <span class="switch-label ${soloBulto ? 'disabled' : ''}" id="label-unidad-${producto.id}">Unidad</span>
                <button class="ios-switch ${soloBulto || soloUnidad ? 'disabled' : ''}" id="switch-${producto.id}" onclick="${soloBulto || soloUnidad ? '' : 'toggleSwitch(\'' + producto.id + '\')'}" ${soloBulto || soloUnidad ? 'disabled' : ''}></button>
                <span class="switch-label ${soloUnidad ? 'disabled' : ''}" id="label-bulto-${producto.id}">Bulto</span>
                ${soloBulto ? '<span class="solo-bulto-badge">Solo por bulto</span>' : ''}
                ${soloUnidad ? '<span class="solo-unidad-badge">Solo por unidad</span>' : ''}
            </div>
            
            <div class="producto-acciones">
                                    <div class="cantidad-control">
                        <button class="btn-cantidad" onclick="cambiarCantidad('${producto.id}', -1)" ${!tieneStock ? 'disabled' : ''}>-</button>
                        <span class="cantidad-display">${cantidadAMostrar}</span>
                        <button class="btn-cantidad" onclick="cambiarCantidad('${producto.id}', 1)" ${!tieneStock ? 'disabled' : ''}>+</button>
                    </div>
                <button class="btn-agregar ${!tieneStock ? 'btn-agregar-disabled' : ''}" onclick="${tieneStock ? 'agregarAlCarrito(\'' + producto.id + '\')' : 'mostrarMensajeError(\'Producto sin stock disponible\')'}" ${!tieneStock ? 'disabled' : ''}>
                    ${tieneStock ? 'Agregar' : 'Sin stock'}
                </button>
            </div>
        </div>
    `;
    
    return card;
}

// ===== FUNCIONES DEL CARRITO =====
function cambiarCantidad(productoId, cambio) {
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;
    
    // Obtener el estado actual del switch
    const esBulto = switchStates[productoId] !== undefined ? switchStates[productoId] : true;
    
    // Obtener la cantidad actual mostrada en la product card
    const display = document.querySelector(`[data-product-id="${productoId}"] .cantidad-display`);
    if (!display) return;
    
    let cantidadActual = parseInt(display.textContent) || 0;
    
    // Calcular la cantidad a agregar/quitar según el switch
    let cantidadAAgregar;
    if (esBulto && producto.unidadesPorBulto > 1) {
        // Switch en Bulto: agregar/quitar bultos completos
        cantidadAAgregar = 1; // Solo 1 bulto por vez
    } else {
        // Switch en Unidad: agregar/quitar unidades individuales
        cantidadAAgregar = 1;
    }
    
    const nuevaCantidad = Math.max(0, cantidadActual + (cambio * cantidadAAgregar));
    
    // Validar que no supere el stock disponible
    const stockDisponible = producto.stock_total || 0;
    if (stockDisponible > 0) {
        // Calcular la cantidad real que se agregaría al carrito
        let cantidadRealAAgregar;
        if (esBulto && producto.unidadesPorBulto > 1) {
            cantidadRealAAgregar = nuevaCantidad * producto.unidadesPorBulto;
        } else {
            cantidadRealAAgregar = nuevaCantidad;
        }
        
        // Verificar si supera el stock
        if (cantidadRealAAgregar > stockDisponible) {
            mostrarMensajeError(`Stock insuficiente. Máximo disponible: ${stockDisponible} unidades`);
            return;
        }
    }
    
    // Actualizar solo el display, no el carrito
    display.textContent = nuevaCantidad;
}

function cambiarCantidadCarrito(productoId, cambio) {
    if (!cart[productoId]) return;
    
    const item = cart[productoId];
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;
    
    // Determinar cuánto cambiar según el tipo de venta
    let cantidadACambiar;
    if (item.tipo === 'bulto' && item.unidadesPorBulto > 1) {
        // Si es bulto, cambiar por unidades por bulto (multiplicar por unidades por bulto)
        cantidadACambiar = cambio * item.unidadesPorBulto;
    } else {
        // Si es unidad, cambiar por unidades individuales
        cantidadACambiar = cambio;
    }
    
    const nuevaCantidad = Math.max(0, item.cantidad + cantidadACambiar);
    
    // Validar que no supere el stock disponible (solo si está aumentando)
    if (cambio > 0) {
        const stockDisponible = producto.stock_total || 0;
        if (stockDisponible > 0 && nuevaCantidad > stockDisponible) {
            mostrarMensajeError(`Stock insuficiente. Máximo disponible: ${stockDisponible} unidades`);
            return;
        }
    }
    
    if (nuevaCantidad === 0) {
        delete cart[productoId];
    } else {
        cart[productoId].cantidad = nuevaCantidad;
    }
    
    actualizarCarrito();
    actualizarCantidadDisplay(productoId);
}

function agregarAlCarrito(productoId) {
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;
    
    // Validar stock disponible
    const stockDisponible = producto.stock_total || 0;
    if (stockDisponible <= 0) {
        mostrarMensajeError('Producto sin stock disponible');
        return;
    }
    
    // Obtener el estado actual del switch
    const esBulto = switchStates[productoId] !== undefined ? switchStates[productoId] : true;
    
    // Debug: mostrar información del producto y estado del switch
    console.log('Agregando al carrito:', {
        productoId,
        nombre: producto.nombre,
        variante: producto.variantes,
        switchState: switchStates[productoId],
        esBulto,
        tipo: esBulto ? 'bulto' : 'unidad',
        unidadesPorBulto: producto.unidadesPorBulto,
        desc_adicional: producto.desc_adicional
    });
    
    // Obtener la cantidad mostrada en el display
    const display = document.querySelector(`[data-product-id="${productoId}"] .cantidad-display`);
    if (!display) return;
    
    let cantidadAMostrada = parseInt(display.textContent) || 0;
    
    // Si no hay cantidad seleccionada, agregar 1 por defecto
    if (cantidadAMostrada === 0) {
        cantidadAMostrada = 1;
        display.textContent = '1';
    }
    
    // Calcular la cantidad real a agregar según el switch
    let cantidadRealAAgregar;
    if (esBulto && producto.unidadesPorBulto > 1) {
        // Switch en Bulto: agregar la cantidad de unidades por bulto multiplicada por la cantidad mostrada
        cantidadRealAAgregar = cantidadAMostrada * producto.unidadesPorBulto;
    } else {
        // Switch en Unidad: usar la cantidad mostrada directamente
        cantidadRealAAgregar = cantidadAMostrada;
    }
    
    // Calcular cantidad total que habría en el carrito después de agregar
    const cantidadActualEnCarrito = cart[productoId] ? cart[productoId].cantidad : 0;
    const cantidadTotalDespuesDeAgregar = cantidadActualEnCarrito + cantidadRealAAgregar;
    
    if (stockDisponible > 0 && cantidadTotalDespuesDeAgregar > stockDisponible) {
        const cantidadDisponibleParaAgregar = Math.max(0, stockDisponible - cantidadActualEnCarrito);
        if (cantidadDisponibleParaAgregar === 0) {
            mostrarMensajeError(`Ya tienes el stock máximo disponible en el carrito (${stockDisponible} unidades)`);
        } else {
            mostrarMensajeError(`Stock insuficiente. Puedes agregar máximo ${cantidadDisponibleParaAgregar} unidades más`);
        }
        return;
    }
    
    console.log('Cálculo de cantidad:', {
        cantidadAMostrada,
        cantidadRealAAgregar,
        esBulto,
        unidadesPorBulto: producto.unidadesPorBulto,
        stockDisponible
    });
    
    if (!cart[productoId]) {
        cart[productoId] = { 
            cantidad: 0, 
            precio: 0, 
            nombre: '', 
            imagen: '',
            tipo: esBulto ? 'bulto' : 'unidad',
            unidadesPorBulto: producto.unidadesPorBulto
        };
    }
    
    cart[productoId].cantidad += cantidadRealAAgregar;
    cart[productoId].precio = producto.precio;
    
    // Usar desc_adicional a partir del tercer carácter cuando es bulto
    if (esBulto && producto.desc_adicional && producto.desc_adicional.length >= 3) {
        cart[productoId].nombre = producto.desc_adicional.substring(2); // A partir del tercer carácter (índice 2)
    } else {
        cart[productoId].nombre = producto.nombre;
    }
    
    cart[productoId].imagen = producto.imagen;
    cart[productoId].tipo = esBulto ? 'bulto' : 'unidad';
    cart[productoId].unidadesPorBulto = producto.unidadesPorBulto;
    
    // Mantener el valor por defecto después de agregar
    display.textContent = '1';
    
    actualizarCarrito();
}

function actualizarCantidadDisplay(productoId) {
    // Esta función ya no se usa para las product cards
    // Solo se mantiene para compatibilidad con el carrito
    const display = document.querySelector(`[data-product-id="${productoId}"] .cantidad-display`);
    if (display) {
        // Solo actualizar si no hay cantidad seleccionada (0)
        if (display.textContent === '0' || display.textContent === '') {
            display.textContent = '0';
        }
    }
}

function eliminarDelCarrito(productoId) {
    delete cart[productoId];
    actualizarCantidadDisplay(productoId);
    actualizarCarrito();
}

function mostrarMensajeError(mensaje) {
    // Crear elemento de mensaje
    const mensajeElement = document.createElement('div');
    mensajeElement.className = 'mensaje-error';
    mensajeElement.innerHTML = `
        <div class="mensaje-error-contenido">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="15" y1="9" x2="9" y2="15"/>
                <line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
            <span>${mensaje}</span>
        </div>
    `;
    
    // Agregar al body
    document.body.appendChild(mensajeElement);
    
    // Remover después de 4 segundos
    setTimeout(() => {
        if (mensajeElement.parentNode) {
            mensajeElement.parentNode.removeChild(mensajeElement);
        }
    }, 4000);
}

// ===== FUNCIONES DE PEDIDOS =====
async function cargarPedidos() {
    const pedidosList = document.getElementById('pedidosList');
    const pedidosEmpty = document.getElementById('pedidosEmpty');
    
    if (!pedidosList || !pedidosEmpty) return;
    
    // Obtener filtros activos
    const filtroEstado = document.getElementById('filtroEstadoPedidos')?.value || '';
    const filtroPeriodo = document.getElementById('filtroPeriodoPedidos')?.value || '';
    
    try {
        // Cargar pedidos reales de Supabase
        let pedidos = await obtenerPedidosReales();
        
        // Aplicar filtros
        pedidos = aplicarFiltrosPedidos(pedidos, filtroEstado, filtroPeriodo);
        
        if (pedidos.length === 0) {
            pedidosList.style.display = 'none';
            pedidosEmpty.style.display = 'block';
            return;
        }
        
        pedidosList.style.display = 'block';
        pedidosEmpty.style.display = 'none';
        
        pedidosList.innerHTML = '';
        
        pedidos.forEach(pedido => {
            const pedidoElement = crearPedidoCard(pedido);
            pedidosList.appendChild(pedidoElement);
        });
        
    } catch (error) {
        console.error('Error al cargar pedidos:', error);
        // Fallback a pedidos de ejemplo si hay error
        let pedidos = generarPedidosReales();
        pedidos = aplicarFiltrosPedidos(pedidos, filtroEstado, filtroPeriodo);
        
        if (pedidos.length === 0) {
            pedidosList.style.display = 'none';
            pedidosEmpty.style.display = 'block';
            return;
        }
        
        pedidosList.style.display = 'block';
        pedidosEmpty.style.display = 'none';
        
        pedidosList.innerHTML = '';
        
        pedidos.forEach(pedido => {
            const pedidoElement = crearPedidoCard(pedido);
            pedidosList.appendChild(pedidoElement);
        });
    }
}

function aplicarFiltrosPedidos(pedidos, filtroEstado, filtroPeriodo) {
    let pedidosFiltrados = [...pedidos];
    
    // Filtro por estado
    if (filtroEstado) {
        pedidosFiltrados = pedidosFiltrados.filter(pedido => pedido.estado === filtroEstado);
    }
    
    // Filtro por período
    if (filtroPeriodo) {
        const dias = parseInt(filtroPeriodo);
        const fechaLimite = new Date();
        fechaLimite.setDate(fechaLimite.getDate() - dias);
        
        pedidosFiltrados = pedidosFiltrados.filter(pedido => {
            const fechaPedido = new Date(pedido.fecha);
            return fechaPedido >= fechaLimite;
        });
    }
    
    return pedidosFiltrados;
}

async function obtenerPedidosReales() {
    if (!supabase) {
        console.warn('Supabase no disponible, usando datos de ejemplo');
        return generarPedidosReales();
    }
    
    // Obtener el usuario actual
    const currentUser = window.authManager?.getCurrentUser();
    if (!currentUser) {
        console.warn('No hay usuario autenticado');
        return [];
    }
    
    try {
        // Obtener pedidos de la tabla 'pedidos' del usuario actual
        const { data: pedidosData, error: pedidosError } = await supabase
            .from('pedidos')
            .select('*')
            .eq('usuario_id', currentUser.id)
            .order('fecha_creacion', { ascending: false });
        
        if (pedidosError) {
            console.error('Error al obtener pedidos:', pedidosError);
            return generarPedidosReales();
        }
        
        if (!pedidosData || pedidosData.length === 0) {
            console.log('No hay pedidos en la base de datos');
            return [];
        }
        
        // Procesar cada pedido para obtener sus items
        const pedidosProcesados = await Promise.all(
            pedidosData.map(async (pedido) => {
                // Obtener items del pedido
                const { data: itemsData, error: itemsError } = await supabase
                    .from('pedidos_items')
                    .select('*')
                    .eq('pedido_id', pedido.id);
                
                if (itemsError) {
                    console.error('Error al obtener items del pedido:', itemsError);
                    return null;
                }
                
                // Procesar items para incluir información del producto
                const itemsProcesados = await Promise.all(
                    itemsData.map(async (item) => {
                        // Obtener información del producto combinando ambas tablas
                        const { data: productoDataExtendida, error: productoErrorExtendida } = await supabase
                            .from('precios_articulos_extendida')
                            .select('*')
                            .eq('cod_articulo', item.cod_articulo)
                            .eq('cod_lista_de_precios', 10)
                            .gte('precio', 3)
                            .single();
                        
                        const { data: productoDataOriginal, error: productoErrorOriginal } = await supabase
                            .from('precios_articulos')
                            .select('desc_adicional')
                            .eq('cod_articulo', item.cod_articulo)
                            .eq('cod_lista_de_precios', 10)
                            .gte('precio', 3)
                            .single();
                        
                        const productoError = productoErrorExtendida || productoErrorOriginal;
                        const productoData = productoDataExtendida ? {
                            ...productoDataExtendida,
                            desc_adicional: productoDataOriginal?.desc_adicional || productoDataExtendida.desc_adicional || ''
                        } : null;
                        
                        if (productoError) {
                            console.error('Error al obtener producto:', productoError);
                            return {
                                nombre: item.nombre || 'Producto no encontrado',
                                cantidad: item.cantidad,
                                precio: item.precio_unitario,
                                codArticulo: item.cod_articulo,
                                imagen: obtenerImagenProducto({ codArticulo: item.cod_articulo, tam: 48 })
                            };
                        }
                        
                        return {
                            nombre: productoData.descripcion || productoData.desc_adicional || item.nombre,
                            cantidad: item.cantidad,
                            precio: item.precio_unitario,
                            codArticulo: item.cod_articulo,
                            imagen: obtenerImagenProducto({ codArticulo: item.cod_articulo, tam: 48 })
                        };
                    })
                );
                
                return {
                    id: pedido.id,
                    fecha: pedido.fecha_creacion,
                    estado: pedido.estado,
                    total: pedido.total,
                    items: itemsProcesados.filter(item => item !== null)
                };
            })
        );
        
        return pedidosProcesados.filter(pedido => pedido !== null);
        
    } catch (error) {
        console.error('Error general al obtener pedidos:', error);
        return generarPedidosReales();
    }
}

function generarPedidosReales() {
    if (!productos || productos.length === 0) {
        return obtenerPedidosEjemplo();
    }
    
    // Tomar algunos productos reales para crear pedidos de ejemplo
    const productosSeleccionados = productos.slice(0, 3);
    
    return [
        {
            id: 'PED-001',
            fecha: '2024-01-15',
            estado: 'confirmado',
            total: productosSeleccionados[0] ? productosSeleccionados[0].precio * 2 : 45000,
            items: productosSeleccionados[0] ? [
                {
                    nombre: productosSeleccionados[0].nombre,
                    cantidad: 2,
                    precio: productosSeleccionados[0].precio,
                    codArticulo: productosSeleccionados[0].id,
                    imagen: obtenerImagenProducto({ codArticulo: productosSeleccionados[0].id, tam: 48 })
                }
            ] : []
        },
        {
            id: 'PED-002',
            fecha: '2024-01-10',
            estado: 'entregado',
            total: productosSeleccionados[1] ? productosSeleccionados[1].precio * 3 : 28000,
            items: productosSeleccionados[1] ? [
                {
                    nombre: productosSeleccionados[1].nombre,
                    cantidad: 3,
                    precio: productosSeleccionados[1].precio,
                    codArticulo: productosSeleccionados[1].id,
                    imagen: obtenerImagenProducto({ codArticulo: productosSeleccionados[1].id, tam: 48 })
                }
            ] : []
        },
        {
            id: 'PED-003',
            fecha: '2024-01-05',
            estado: 'pendiente',
            total: productosSeleccionados[2] ? productosSeleccionados[2].precio * 1 : 15000,
            items: productosSeleccionados[2] ? [
                {
                    nombre: productosSeleccionados[2].nombre,
                    cantidad: 1,
                    precio: productosSeleccionados[2].precio,
                    codArticulo: productosSeleccionados[2].id,
                    imagen: obtenerImagenProducto({ codArticulo: productosSeleccionados[2].id, tam: 48 })
                }
            ] : []
        }
    ];
}

function obtenerPedidosEjemplo() {
    return [
        {
            id: 'PED-001',
            fecha: '2024-01-15',
            estado: 'confirmado',
            total: 45000,
            items: [
                {
                    nombre: 'ACEIT COCINERO GIRASOL 4X5L',
                    cantidad: 2,
                    precio: 11296,
                    codArticulo: '130215005',
                    imagen: obtenerImagenProducto({ codArticulo: '130215005', tam: 48 })
                },
                {
                    nombre: 'Lucchetti Spaghetti',
                    cantidad: 5,
                    precio: 4480,
                    codArticulo: '130513006',
                    imagen: obtenerImagenProducto({ codArticulo: '130513006', tam: 48 })
                }
            ]
        },
        {
            id: 'PED-002',
            fecha: '2024-01-10',
            estado: 'entregado',
            total: 28000,
            items: [
                {
                    nombre: 'Producto Ejemplo 1',
                    cantidad: 3,
                    precio: 1500,
                    codArticulo: '130513007',
                    imagen: obtenerImagenProducto({ codArticulo: '130513007', tam: 48 })
                }
            ]
        },
        {
            id: 'PED-003',
            fecha: '2024-01-05',
            estado: 'pendiente',
            total: 15000,
            items: [
                {
                    nombre: 'Producto Ejemplo 2',
                    cantidad: 1,
                    precio: 2500,
                    codArticulo: '130513008',
                    imagen: obtenerImagenProducto({ codArticulo: '130513008', tam: 48 })
                }
            ]
        }
    ];
}

function crearPedidoCard(pedido) {
    const pedidoElement = document.createElement('div');
    pedidoElement.className = 'pedido-card';
    
    const fechaFormateada = new Date(pedido.fecha).toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    
    pedidoElement.innerHTML = `
        <div class="pedido-header">
            <div class="pedido-info">
                <div class="pedido-numero">${pedido.id}</div>
                <div class="pedido-fecha">${fechaFormateada}</div>
            </div>
            <span class="pedido-estado ${pedido.estado}">${obtenerTextoEstado(pedido.estado)}</span>
        </div>
        
        <div class="pedido-items">
            ${pedido.items.map(item => `
                <div class="pedido-item">
                    <img src="${item.imagen}" alt="${item.nombre}" class="pedido-item-imagen" 
                         onerror="this.onerror=null; this.innerHTML='<svg width=\'48\' height=\'48\' viewBox=\'0 0 48 48\' fill=\'none\' xmlns=\'http://www.w3.org/2000/svg\'><rect width=\'48\' height=\'48\' fill=\'#F3F4F6\'/><path d=\'M24 12C20.6863 12 18 14.6863 18 18C18 21.3137 20.6863 24 24 24C27.3137 24 30 21.3137 30 18C30 14.6863 27.3137 12 24 12Z\' fill=\'#9B9BA0\'/><path d=\'M24 26C26.2091 26 28 24.2091 28 22H20C20 24.2091 21.7909 26 24 26Z\' fill=\'#9B9BA0\'/></svg>'; this.style.background='#F3F4F6'; this.style.borderRadius='6px'; this.style.display='flex'; this.style.alignItems='center'; this.style.justifyContent='center';">
                    <div class="pedido-item-info">
                        <div class="pedido-item-nombre">${item.nombre}</div>
                        <div class="pedido-item-details">
                            <span class="pedido-item-cantidad">${item.cantidad}</span>
                            <span>$${item.precio.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
        
        <div class="pedido-footer">
                                    <div class="pedido-total">$${pedido.total.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
            <div class="pedido-acciones">
                <button class="btn-pedido btn-ver" onclick="verDetallePedido('${pedido.id}')">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                    </svg>
                    Ver Detalle
                </button>
                ${pedido.estado === 'pendiente' ? `
                    <button class="btn-pedido btn-cancelar" onclick="cancelarPedido('${pedido.id}')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                        </svg>
                        Cancelar
                    </button>
                ` : ''}
            </div>
        </div>
    `;
    
    return pedidoElement;
}

function obtenerTextoEstado(estado) {
    const estados = {
        'pendiente': 'Pendiente',
        'confirmado': 'Confirmado',
        'en_proceso': 'En Proceso',
        'enviado': 'Enviado',
        'entregado': 'Entregado',
        'cancelado': 'Cancelado'
    };
    return estados[estado] || estado;
}

async function verDetallePedido(pedidoId) {
    try {
        // Buscar el pedido en Supabase
        let pedido;
        
        if (supabase) {
            const { data: pedidoData, error: pedidoError } = await supabase
                .from('pedidos')
                .select('*')
                .eq('id', pedidoId)
                .single();
            
            if (pedidoError) {
                console.error('Error al obtener pedido:', pedidoError);
                // Fallback a pedidos de ejemplo
                const pedidos = generarPedidosReales();
                pedido = pedidos.find(p => p.id === pedidoId);
            } else {
                // Obtener items del pedido
                const { data: itemsData, error: itemsError } = await supabase
                    .from('pedidos_items')
                    .select('*')
                    .eq('pedido_id', pedidoId);
                
                if (itemsError) {
                    console.error('Error al obtener items del pedido:', itemsError);
                    return;
                }
                
                // Procesar items
                const itemsProcesados = await Promise.all(
                    itemsData.map(async (item) => {
                        // Obtener información del producto combinando ambas tablas
                        const { data: productoDataExtendida, error: productoErrorExtendida } = await supabase
                            .from('precios_articulos_extendida')
                            .select('*')
                            .eq('cod_articulo', item.cod_articulo)
                            .eq('cod_lista_de_precios', 10)
                            .gte('precio', 3)
                            .single();
                        
                        const { data: productoDataOriginal, error: productoErrorOriginal } = await supabase
                            .from('precios_articulos')
                            .select('desc_adicional')
                            .eq('cod_articulo', item.cod_articulo)
                            .eq('cod_lista_de_precios', 10)
                            .gte('precio', 3)
                            .single();
                        
                        const productoError = productoErrorExtendida || productoErrorOriginal;
                        const productoData = productoDataExtendida ? {
                            ...productoDataExtendida,
                            desc_adicional: productoDataOriginal?.desc_adicional || productoDataExtendida.desc_adicional || ''
                        } : null;
                        
                        if (productoError) {
                            return {
                                nombre: item.nombre || 'Producto no encontrado',
                                cantidad: item.cantidad,
                                precio: item.precio_unitario,
                                codArticulo: item.cod_articulo,
                                imagen: obtenerImagenProducto({ codArticulo: item.cod_articulo, tam: 64 })
                            };
                        }
                        
                        return {
                            nombre: productoData.descripcion || productoData.desc_adicional || item.nombre,
                            cantidad: item.cantidad,
                            precio: item.precio_unitario,
                            codArticulo: item.cod_articulo,
                            imagen: obtenerImagenProducto({ codArticulo: item.cod_articulo, tam: 64 })
                        };
                    })
                );
                
                pedido = {
                    id: pedidoData.id,
                    fecha: pedidoData.fecha_creacion,
                    estado: pedidoData.estado,
                    total: pedidoData.total,
                    items: itemsProcesados
                };
            }
        } else {
            // Fallback a pedidos de ejemplo
            const pedidos = generarPedidosReales();
            pedido = pedidos.find(p => p.id === pedidoId);
        }
        
        if (!pedido) {
            mostrarMensajeError('Pedido no encontrado');
            return;
        }
    
        // Crear contenido del detalle
        const detalleHTML = `
            <div class="detalle-pedido">
                <div class="detalle-header">
                    <h4>Pedido ${pedido.id}</h4>
                    <span class="pedido-estado ${pedido.estado}">${obtenerTextoEstado(pedido.estado)}</span>
                </div>
                
                <div class="detalle-info">
                    <div class="info-item">
                        <strong>Fecha:</strong> ${new Date(pedido.fecha).toLocaleDateString('es-ES', {
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric'
                        })}
                    </div>
                    <div class="info-item">
                        <strong>Total:</strong> $${pedido.total.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                    </div>
                    <div class="info-item">
                        <strong>Items:</strong> ${pedido.items.length}
                    </div>
                </div>
                
                <div class="detalle-items">
                    <h5>Productos</h5>
                    ${pedido.items.map(item => `
                        <div class="detalle-item">
                            <img src="${item.imagen}" alt="${item.nombre}" class="detalle-item-imagen" 
                                 onerror="this.onerror=null; this.innerHTML='<svg width=\'64\' height=\'64\' viewBox=\'0 0 64 64\' fill=\'none\' xmlns=\'http://www.w3.org/2000/svg\'><rect width=\'64\' height=\'64\' fill=\'#F3F4F6\'/><path d=\'M32 16C25.3726 16 20 21.3726 20 28C20 34.6274 25.3726 40 32 40C38.6274 40 44 34.6274 44 28C44 21.3726 38.6274 16 32 16Z\' fill=\'#9B9BA0\'/><path d=\'M32 36C35.3137 36 38 33.3137 38 30H26C26 33.3137 28.6863 36 32 36Z\' fill=\'#9B9BA0\'/></svg>'; this.style.background='#F3F4F6'; this.style.borderRadius='8px'; this.style.display='flex'; this.style.alignItems='center'; this.style.justifyContent='center';">
                            <div class="detalle-item-info">
                                <div class="detalle-item-nombre">${item.nombre}</div>
                                <div class="detalle-item-details">
                                    <span class="detalle-item-cantidad">Cantidad: ${item.cantidad}</span>
                                    <span class="detalle-item-precio">$${item.precio.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                    <span class="detalle-item-subtotal">Subtotal: $${(item.precio * item.cantidad).toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
                
                <div class="detalle-acciones">
                    <button class="btn-moderno btn-cancelar" onclick="cerrarDetallePedido()">
                        Cerrar
                    </button>
                    ${pedido.estado === 'pendiente' ? `
                        <button class="btn-moderno btn-confirmar" onclick="cancelarPedido('${pedido.id}')">
                            Cancelar Pedido
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
        
        // Mostrar modal de detalle
        mostrarModalDetalle(detalleHTML);
        
    } catch (error) {
        console.error('Error al obtener detalle del pedido:', error);
        mostrarMensajeError('Error al cargar el detalle del pedido');
    }
}

function mostrarModalDetalle(contenido) {
    // Crear modal dinámico
    const modalHTML = `
        <div class="modal fade" id="detallePedidoModal" tabindex="-1">
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Detalle del Pedido</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        ${contenido}
                    </div>
                </div>
            </div>
        </div>
    `;
    
    // Remover modal anterior si existe
    const modalAnterior = document.getElementById('detallePedidoModal');
    if (modalAnterior) {
        modalAnterior.remove();
    }
    
    // Agregar nuevo modal al body
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    
    // Mostrar modal
    const modal = new bootstrap.Modal(document.getElementById('detallePedidoModal'));
    modal.show();
    
    // Limpiar modal cuando se cierre
    document.getElementById('detallePedidoModal').addEventListener('hidden.bs.modal', function() {
        this.remove();
    });
}

function cerrarDetallePedido() {
    const modal = bootstrap.Modal.getInstance(document.getElementById('detallePedidoModal'));
    if (modal) {
        modal.hide();
    }
}

function cancelarPedido(pedidoId) {
    if (confirm('¿Estás seguro de que quieres cancelar este pedido?')) {
        // En una implementación real, aquí se haría la llamada a Supabase
        console.log(`Cancelar pedido: ${pedidoId}`);
        
        // Mostrar mensaje de éxito
        mostrarMensajeError('Pedido cancelado exitosamente');
        
        // Cerrar modal de detalle si está abierto
        const modalDetalle = bootstrap.Modal.getInstance(document.getElementById('detallePedidoModal'));
        if (modalDetalle) {
            modalDetalle.hide();
        }
        
        // Recargar la lista de pedidos
        setTimeout(() => {
            cargarPedidos();
        }, 1000);
    }
}

function limpiarFiltrosPedidos() {
    const filtroEstado = document.getElementById('filtroEstadoPedidos');
    const filtroPeriodo = document.getElementById('filtroPeriodoPedidos');
    
    if (filtroEstado) filtroEstado.value = '';
    if (filtroPeriodo) filtroPeriodo.value = '';
    
    cargarPedidos(); // Recargar con filtros limpios
}

function actualizarCarrito() {
    const cartItems = document.getElementById('cartItems');
    const cartTotal = document.getElementById('cartTotal');
    const cartBadge = document.getElementById('cartBadge');
    
    if (!cartItems || !cartTotal || !cartBadge) return;
    
    // Actualizar badge - mostrar cantidad de productos diferentes (IDs)
    const totalItems = Object.keys(cart).length;
    cartBadge.textContent = totalItems;
    
    // Actualizar items del carrito
    cartItems.innerHTML = '';
    let total = 0;
    
    Object.entries(cart).forEach(([productoId, item]) => {
        const itemElement = document.createElement('div');
        itemElement.className = 'cart-item';
        
        // Obtener información del producto original
        const producto = productos.find(p => p.id === productoId);
        if (!producto) return;
        
        // Calcular información del tipo de venta
        const esBulto = item.tipo === 'bulto';
        const tipoTexto = esBulto ? 'Bulto' : 'Unidad';
        
        // Calcular precio según el tipo
        let precioMostrar = producto.precio;
        if (esBulto && producto.unidadesPorBulto > 1) {
            if (producto.descuento && producto.descuento > 0) {
                // Precio por unidad con descuento aplicado
                precioMostrar = (producto.precio * producto.unidadesPorBulto * (1 - producto.descuento / 100)) / producto.unidadesPorBulto;
            } else {
                precioMostrar = producto.precio; // Precio unitario normal
            }
        } else {
            precioMostrar = producto.precio; // Precio unitario sin descuento
        }
        
        // Calcular subtotal según el tipo
        let subtotal;
        if (esBulto && item.unidadesPorBulto > 1) {
            // Para bultos: precio por cantidad total de unidades (ya está en item.cantidad)
            subtotal = precioMostrar * item.cantidad;
        } else {
            // Para unidades: precio por cantidad
            subtotal = precioMostrar * item.cantidad;
        }
        
        itemElement.innerHTML = `
            <div class="cart-item-info">
                <img src="${item.imagen}" alt="${item.nombre}" class="cart-item-imagen" 
                     onerror="this.src='https://via.placeholder.com/48x48?text=Error'">
                <div class="cart-item-details">
                    <h4>${item.nombre}</h4>
                    <div class="cart-item-meta">
                        <span class="cart-item-tipo">${tipoTexto}</span>
                        <span class="cart-item-precio">$${precioMostrar.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                    </div>
                    <p class="cart-item-cantidad">
                        ${esBulto && item.unidadesPorBulto > 1 ? 
                            `${Math.floor(item.cantidad / item.unidadesPorBulto)} bulto(s) (${item.cantidad} unidades)` : 
                            `${item.cantidad} unidad(es)`
                        }
                    </p>
                </div>
            </div>
            <div class="cart-item-actions">
                <button class="btn-cantidad-cart" onclick="cambiarCantidadCarrito('${productoId}', -1)">-</button>
                <span class="cantidad-display-cart">${esBulto && item.unidadesPorBulto > 1 ? Math.floor(item.cantidad / item.unidadesPorBulto) : item.cantidad}</span>
                <button class="btn-cantidad-cart" onclick="cambiarCantidadCarrito('${productoId}', 1)">+</button>
                <button class="btn-eliminar-cart" onclick="eliminarDelCarrito('${productoId}')">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                    </svg>
                </button>
            </div>
            <div class="cart-item-subtotal">
                                        <span>Subtotal: $${subtotal.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </div>
        `;
        cartItems.appendChild(itemElement);
        
        total += subtotal;
    });
    
    // Actualizar el total del carrito
            cartTotal.textContent = total.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
}

// ===== ORDENACIÓN =====
function ordenarPor(criterio) {
    if (!criterio) return;
    
    let productosOrdenados = [...productos];
    
    switch(criterio) {
        case 'precio-asc':
            productosOrdenados.sort((a, b) => a.precio - b.precio);
            break;
        case 'precio-desc':
            productosOrdenados.sort((a, b) => b.precio - a.precio);
            break;
        case 'descuento':
            productosOrdenados.sort((a, b) => {
                const descA = a.descuento || 0;
                const descB = b.descuento || 0;
                return descB - descA;
            });
            break;
        case 'id':
            productosOrdenados.sort((a, b) => a.id - b.id);
            break;
    }
    
    renderProductos(productosOrdenados);
}

// ===== FILTROS =====
async function cargarFiltros(filtrosActivos = {}) {
    try {
        let marcas = [];
        let categorias = [];
        let familias = [];
        
        if (supabase) {
            // Construir query base
            let query = supabase
                .from('precios_articulos_extendida')
                .select('marca,categoria,familia')
                .eq('cod_lista_de_precios', 10)
                .gte('precio', 3);
            
            // Aplicar filtros activos
            if (filtrosActivos.familia) {
                query = query.eq('familia', filtrosActivos.familia);
            }
            if (filtrosActivos.marca) {
                query = query.eq('marca', filtrosActivos.marca);
            }
            if (filtrosActivos.categoria) {
                query = query.eq('categoria', filtrosActivos.categoria);
            }
            
            const { data, error } = await query;
            
            if (!error && data) {
                // Filtrar valores únicos y no nulos
                marcas = [...new Set(data.map(item => item.marca))].filter(marca => marca && marca.trim() !== '');
                categorias = [...new Set(data.map(item => item.categoria))].filter(categoria => categoria && categoria.trim() !== '');
                familias = [...new Set(data.map(item => item.familia))].filter(familia => familia && familia.trim() !== '');
            }
        } else {
            // Fallback a datos locales si no hay Supabase
            let productosFiltrados = productos;
            
            if (filtrosActivos.familia) {
                productosFiltrados = productosFiltrados.filter(p => p.familia === filtrosActivos.familia);
            }
            if (filtrosActivos.marca) {
                productosFiltrados = productosFiltrados.filter(p => p.marca === filtrosActivos.marca);
            }
            if (filtrosActivos.categoria) {
                productosFiltrados = productosFiltrados.filter(p => p.categoria === filtrosActivos.categoria);
            }
            
            marcas = [...new Set(productosFiltrados.map(p => p.marca))];
            categorias = [...new Set(productosFiltrados.map(p => p.categoria))];
            familias = [...new Set(productosFiltrados.map(p => p.familia))];
        }
        
        const filtroMarca = document.getElementById('filtroMarca');
        const filtroCategoria = document.getElementById('filtroCategoria');
        const filtroFamilia = document.getElementById('filtroFamilia');
        
        if (filtroMarca) {
            filtroMarca.innerHTML = '<option value="">Todas las marcas</option>';
            marcas.sort().forEach(marca => {
                const option = document.createElement('option');
                option.value = marca;
                option.textContent = marca;
                filtroMarca.appendChild(option);
            });
        }
        
        if (filtroCategoria) {
            filtroCategoria.innerHTML = '<option value="">Todas las categorías</option>';
            categorias.sort().forEach(categoria => {
                const option = document.createElement('option');
                option.value = categoria;
                option.textContent = categoria;
                filtroCategoria.appendChild(option);
            });
        }
        
        if (filtroFamilia) {
            filtroFamilia.innerHTML = '<option value="">Todas las familias</option>';
            familias.sort().forEach(familia => {
                const option = document.createElement('option');
                option.value = familia;
                option.textContent = familia;
                filtroFamilia.appendChild(option);
            });
        }
        
    } catch (error) {
        console.error('Error al cargar filtros:', error);
        // Fallback a datos locales en caso de error
        const marcas = [...new Set(productos.map(p => p.marca))];
        const categorias = [...new Set(productos.map(p => p.categoria))];
        const familias = [...new Set(productos.map(p => p.familia))];
        
        const filtroMarca = document.getElementById('filtroMarca');
        const filtroCategoria = document.getElementById('filtroCategoria');
        const filtroFamilia = document.getElementById('filtroFamilia');
        
        if (filtroMarca) {
            filtroMarca.innerHTML = '<option value="">Todas las marcas</option>';
            marcas.forEach(marca => {
                const option = document.createElement('option');
                option.value = marca;
                option.textContent = marca;
                filtroMarca.appendChild(option);
            });
        }
        
        if (filtroCategoria) {
            filtroCategoria.innerHTML = '<option value="">Todas las categorías</option>';
            categorias.forEach(categoria => {
                const option = document.createElement('option');
                option.value = categoria;
                option.textContent = categoria;
                filtroCategoria.appendChild(option);
            });
        }
        
        if (filtroFamilia) {
            filtroFamilia.innerHTML = '<option value="">Todas las familias</option>';
            familias.forEach(familia => {
                const option = document.createElement('option');
                option.value = familia;
                option.textContent = familia;
                filtroFamilia.appendChild(option);
            });
        }
    }
}

async function aplicarFiltros() {
    let productosFiltrados = productos;
    
    if (filtrosActivos.marca) {
        productosFiltrados = productosFiltrados.filter(p => p.marca === filtrosActivos.marca);
    }
    
    if (filtrosActivos.categoria) {
        productosFiltrados = productosFiltrados.filter(p => p.categoria === filtrosActivos.categoria);
    }
    
    if (filtrosActivos.familia) {
        productosFiltrados = productosFiltrados.filter(p => p.familia === filtrosActivos.familia);
    }
    
    renderProductos(productosFiltrados);
}

async function recargarFiltrosDependientes(filtroCambiado) {
    // Limpiar filtros que dependen del filtro cambiado
    if (filtroCambiado === 'familia') {
        filtrosActivos.marca = '';
        filtrosActivos.categoria = '';
    } else if (filtroCambiado === 'marca') {
        filtrosActivos.categoria = '';
    }
    
    // Recargar filtros con los filtros activos actuales
    await cargarFiltros(filtrosActivos);
    
    // Restaurar valores seleccionados en los filtros que no se limpiaron
    const filtroMarca = document.getElementById('filtroMarca');
    const filtroCategoria = document.getElementById('filtroCategoria');
    const filtroFamilia = document.getElementById('filtroFamilia');
    
    if (filtroMarca && filtrosActivos.marca) {
        filtroMarca.value = filtrosActivos.marca;
    }
    if (filtroCategoria && filtrosActivos.categoria) {
        filtroCategoria.value = filtrosActivos.categoria;
    }
    if (filtroFamilia && filtrosActivos.familia) {
        filtroFamilia.value = filtrosActivos.familia;
    }
}

async function limpiarFiltros() {
    // Limpiar todos los filtros
    filtrosActivos = {
        marca: '',
        categoria: '',
        familia: ''
    };
    
    // Limpiar valores en los selects
    const filtroMarca = document.getElementById('filtroMarca');
    const filtroCategoria = document.getElementById('filtroCategoria');
    const filtroFamilia = document.getElementById('filtroFamilia');
    
    if (filtroMarca) filtroMarca.value = '';
    if (filtroCategoria) filtroCategoria.value = '';
    if (filtroFamilia) filtroFamilia.value = '';
    
    // Recargar filtros con todos los valores disponibles
    await cargarFiltros();
    
    // Mostrar todos los productos
    renderProductos(productos);
}

// ===== BÚSQUEDA =====
function buscarProductos(query) {
    if (!query || query.trim() === '') {
        renderProductos(productos);
        return;
    }
    
    const queryLower = query.toLowerCase();
    const productosFiltrados = productos.filter(producto =>
        producto.nombre.toLowerCase().includes(queryLower) ||
        producto.marca.toLowerCase().includes(queryLower) ||
        producto.categoria.toLowerCase().includes(queryLower) ||
        producto.familia.toLowerCase().includes(queryLower)
    );
    
    renderProductos(productosFiltrados);
}

// ===== EVENT LISTENERS =====
function inicializarEventListeners() {
    // Manejar error del logo
    const logo = document.querySelector('.brand-logo');
    if (logo) {
        logo.addEventListener('error', function() {
            this.style.display = 'none';
            const brand = this.closest('.navbar-brand');
            if (brand) {
                const fallback = document.createElement('div');
                fallback.className = 'logo-fallback';
                fallback.innerHTML = 'AD';
                fallback.style.cssText = `
                    font-weight: 700;
                    font-size: 1.5rem;
                    color: var(--color-primary);
                    background: var(--color-white);
                    border: 2px solid var(--color-primary);
                    border-radius: 50%;
                    width: 40px;
                    height: 40px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-right: var(--spacing-2);
                `;
                brand.insertBefore(fallback, this);
            }
        });
    }
    
    // Toggle filtros
    const toggleFiltrosBtn = document.getElementById('toggleFiltrosBtn');
    const filtrosContainer = document.getElementById('filtrosContainer');
    
    if (toggleFiltrosBtn && filtrosContainer) {
        toggleFiltrosBtn.addEventListener('click', () => {
            filtrosContainer.classList.toggle('show');
        });
    }
    
    // Filtros
    const filtroMarca = document.getElementById('filtroMarca');
    const filtroCategoria = document.getElementById('filtroCategoria');
    const filtroFamilia = document.getElementById('filtroFamilia');
    
    if (filtroMarca) {
        filtroMarca.addEventListener('change', async (e) => {
            filtrosActivos.marca = e.target.value;
            await recargarFiltrosDependientes('marca');
            await aplicarFiltros();
        });
    }
    
    if (filtroCategoria) {
        filtroCategoria.addEventListener('change', async (e) => {
            filtrosActivos.categoria = e.target.value;
            await aplicarFiltros();
        });
    }
    
    if (filtroFamilia) {
        filtroFamilia.addEventListener('change', async (e) => {
            filtrosActivos.familia = e.target.value;
            await recargarFiltrosDependientes('familia');
            await aplicarFiltros();
        });
    }
    
    // Búsqueda
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            buscarProductos(e.target.value);
        });
    }
    
    // Botón de búsqueda
    const searchBtn = document.querySelector('.search-btn');
    if (searchBtn) {
        searchBtn.addEventListener('click', () => {
            const query = searchInput?.value || '';
            buscarProductos(query);
        });
    }
    
    // Event listeners para pedidos
    const pedidosModal = document.getElementById('pedidosModal');
    if (pedidosModal) {
        pedidosModal.addEventListener('shown.bs.modal', cargarPedidos);
    }
    
    const filtroEstadoPedidos = document.getElementById('filtroEstadoPedidos');
    if (filtroEstadoPedidos) {
        filtroEstadoPedidos.addEventListener('change', cargarPedidos);
    }
    
    const filtroPeriodoPedidos = document.getElementById('filtroPeriodoPedidos');
    if (filtroPeriodoPedidos) {
        filtroPeriodoPedidos.addEventListener('change', cargarPedidos);
    }
}

// ===== PERFIL DE USUARIO =====
function cargarPerfilUsuario() {
    const userProfile = document.getElementById('userProfile');
    if (!userProfile) return;
    
    // Obtener datos del usuario desde authManager o localStorage como fallback
    const currentUser = window.authManager?.getCurrentUser();
    let nombre = 'Usuario';
    let foto = 'https://ui-avatars.com/api/?name=Usuario&size=64';
    
    if (currentUser) {
        nombre = currentUser.user_metadata?.nombre || currentUser.email || 'Usuario';
        foto = currentUser.user_metadata?.foto || 
               `https://ui-avatars.com/api/?name=${encodeURIComponent(nombre)}&size=64`;
    } else {
        // Fallback a localStorage
        nombre = localStorage.getItem('b2b_user_nombre') || 'Usuario';
        foto = localStorage.getItem('b2b_user_foto') || 
               `https://ui-avatars.com/api/?name=${encodeURIComponent(nombre)}&size=64`;
    }
    
    userProfile.innerHTML = `
        <img src="${foto}" alt="Foto de perfil" onerror="this.src='https://ui-avatars.com/api/?name=Usuario&size=64'">
        <span>${nombre}</span>
    `;
}

// ===== PROCESAMIENTO DE COMPRA =====
function procesarCompra() {
    if (Object.keys(cart).length === 0) {
        alert('El carrito está vacío');
        return;
    }
    
    // Mostrar modal de resumen
    const resumenModal = new bootstrap.Modal(document.getElementById('resumenModal'));
    resumenModal.show();
    
    // Llenar contenido del resumen
    const resumenContent = document.getElementById('resumenContent');
    const totalAmount = document.getElementById('totalAmount');
    
    if (resumenContent && totalAmount) {
        let html = '';
        let total = 0;
        
        Object.entries(cart).forEach(([productoId, item]) => {
            const subtotal = item.precio * item.cantidad;
            total += subtotal;
            
            html += `
                <div class="resumen-item">
                    <span class="resumen-item-nombre">${item.nombre}</span>
                    <span class="resumen-item-cantidad">× ${item.cantidad}</span>
                                            <span class="resumen-item-precio">$${subtotal.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                </div>
            `;
        });
        
        resumenContent.innerHTML = html;
        totalAmount.textContent = `$${total.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    }
    
    // Inicializar opciones de entrega
    inicializarOpcionesEntrega();
    
    // Event listener para limpiar cuando se cierre el modal
    const modal = document.getElementById('resumenModal');
    if (modal) {
        modal.addEventListener('hidden.bs.modal', function() {
            // Limpiar selecciones
            const retiroRadio = document.getElementById('retiroRadio');
            const domicilioRadio = document.getElementById('domicilioRadio');
            const fechaRetiroContainer = document.getElementById('fechaRetiroContainer');
            const btnConfirmar = document.getElementById('btnConfirmar');
            
            if (retiroRadio) retiroRadio.checked = false;
            if (domicilioRadio) domicilioRadio.checked = false;
            if (fechaRetiroContainer) fechaRetiroContainer.style.display = 'none';
            if (btnConfirmar) btnConfirmar.disabled = true;
            
            // Remover clases selected
            document.querySelectorAll('.opcion-entrega').forEach(opcion => {
                opcion.classList.remove('selected');
            });
        });
    }
}

// Función para inicializar las opciones de entrega
function inicializarOpcionesEntrega() {
    const retiroRadio = document.getElementById('retiroRadio');
    const domicilioRadio = document.getElementById('domicilioRadio');
    const fechaRetiroContainer = document.getElementById('fechaRetiroContainer');
    const btnConfirmar = document.getElementById('btnConfirmar');
    
    // Limpiar selecciones previas
    if (retiroRadio) retiroRadio.checked = false;
    if (domicilioRadio) domicilioRadio.checked = false;
    if (fechaRetiroContainer) fechaRetiroContainer.style.display = 'none';
    if (btnConfirmar) btnConfirmar.disabled = true;
    
    // Remover clases selected
    document.querySelectorAll('.opcion-entrega').forEach(opcion => {
        opcion.classList.remove('selected');
    });
    
    // Event listeners para los radio buttons
    if (retiroRadio) {
        retiroRadio.addEventListener('change', function() {
            if (this.checked) {
                document.getElementById('opcionRetiro').classList.add('selected');
                document.getElementById('opcionDomicilio').classList.remove('selected');
                fechaRetiroContainer.style.display = 'block';
                cargarFechasRetiro();
                validarConfirmacion();
            }
        });
    }
    
    if (domicilioRadio) {
        domicilioRadio.addEventListener('change', function() {
            if (this.checked) {
                document.getElementById('opcionDomicilio').classList.add('selected');
                document.getElementById('opcionRetiro').classList.remove('selected');
                fechaRetiroContainer.style.display = 'none';
                validarConfirmacion();
            }
        });
    }
    
    // Event listener para el selector de fecha
    const fechaRetiro = document.getElementById('fechaRetiro');
    if (fechaRetiro) {
        fechaRetiro.addEventListener('change', validarConfirmacion);
    }
}

// Función para cargar las fechas de retiro (próximos 5 días hábiles)
function cargarFechasRetiro() {
    const fechaRetiro = document.getElementById('fechaRetiro');
    if (!fechaRetiro) return;
    
    // Limpiar opciones existentes
    fechaRetiro.innerHTML = '<option value="">Selecciona una fecha</option>';
    
    const fechas = obtenerProximosDiasHabiles(5);
    
    fechas.forEach(fecha => {
        const option = document.createElement('option');
        option.value = fecha.value;
        option.textContent = fecha.texto;
        fechaRetiro.appendChild(option);
    });
}

// Función para obtener los próximos días hábiles
function obtenerProximosDiasHabiles(cantidad) {
    const fechas = [];
    const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const meses = [
        'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];
    
    let fechaActual = new Date();
    let diasEncontrados = 0;
    
    while (diasEncontrados < cantidad) {
        fechaActual.setDate(fechaActual.getDate() + 1);
        const diaSemana = fechaActual.getDay();
        
        // Excluir sábados (6) y domingos (0)
        if (diaSemana !== 0 && diaSemana !== 6) {
            const dia = fechaActual.getDate();
            const mes = meses[fechaActual.getMonth()];
            const año = fechaActual.getFullYear();
            const nombreDia = diasSemana[diaSemana];
            
            fechas.push({
                value: fechaActual.toISOString().split('T')[0],
                texto: `${nombreDia} ${dia} de ${mes} de ${año} de 8:00hs a 13:00hs`
            });
            
            diasEncontrados++;
        }
    }
    
    return fechas;
}

// Función para validar si se puede confirmar el pedido
function validarConfirmacion() {
    const retiroRadio = document.getElementById('retiroRadio');
    const domicilioRadio = document.getElementById('domicilioRadio');
    const fechaRetiro = document.getElementById('fechaRetiro');
    const btnConfirmar = document.getElementById('btnConfirmar');
    
    if (!btnConfirmar) return;
    
    let puedeConfirmar = false;
    
    if (retiroRadio && retiroRadio.checked) {
        // Si es retiro, debe seleccionar una fecha
        puedeConfirmar = fechaRetiro && fechaRetiro.value !== '';
    } else if (domicilioRadio && domicilioRadio.checked) {
        // Si es domicilio, puede confirmar directamente
        puedeConfirmar = true;
    }
    
    btnConfirmar.disabled = !puedeConfirmar;
}

async function confirmarCompra() {
    try {
        if (!supabase) {
            console.warn('Supabase no disponible, simulando compra');
            alert('¡Compra realizada con éxito!');
            cart = {};
            actualizarCarrito();
            const modal = bootstrap.Modal.getInstance(document.getElementById('resumenModal'));
            if (modal) modal.hide();
            return;
        }
        
        // Obtener usuario actual
        const currentUser = window.authManager?.getCurrentUser();
        if (!currentUser) {
            throw new Error('No hay usuario autenticado');
        }
        const usuarioId = currentUser.id;
        
        // Calcular total
        const total = Object.values(cart).reduce((sum, item) => sum + (item.cantidad * item.precio), 0);
        
        // Preparar items para la base de datos
        const items = Object.entries(cart).map(([productoId, item]) => {
            const producto = productos.find(p => p.id === productoId);
            return {
                cod_articulo: productoId,
                nombre: item.nombre,
                cantidad: item.cantidad,
                precio_unitario: item.precio,
                tipo: item.tipo,
                unidades_por_bulto: item.unidadesPorBulto
            };
        });
        
        // Obtener tipo de entrega y fecha de retiro
        const retiroRadio = document.getElementById('retiroRadio');
        const domicilioRadio = document.getElementById('domicilioRadio');
        const fechaRetiro = document.getElementById('fechaRetiro');
        
        let tipoEntrega = null;
        let fechaRetiroValue = null;
        
        if (retiroRadio && retiroRadio.checked) {
            tipoEntrega = 'retiro';
            fechaRetiroValue = fechaRetiro ? fechaRetiro.value : null;
        } else if (domicilioRadio && domicilioRadio.checked) {
            tipoEntrega = 'domicilio';
        } else {
            throw new Error('Debes seleccionar un método de entrega');
        }
        
        // Validar fecha de retiro si es retiro en depósito
        if (tipoEntrega === 'retiro' && !fechaRetiroValue) {
            throw new Error('Debes seleccionar una fecha de retiro');
        }
        
        // Crear pedido en Supabase
        console.log('🔄 Creando pedido con datos:', {
            usuarioId,
            total,
            tipoEntrega,
            fechaRetiro: fechaRetiroValue,
            items: items
        });
        
        if (!supabase) {
            console.warn('Supabase no disponible, simulando compra');
            alert('¡Compra realizada con éxito!');
            cart = {};
            actualizarCarrito();
            const modal = bootstrap.Modal.getInstance(document.getElementById('resumenModal'));
            if (modal) modal.hide();
            return;
        }
        
        // Primero crear el pedido
        const { data: pedidoData, error: pedidoError } = await supabase
            .from('pedidos')
            .insert({
                usuario_id: usuarioId,
                total: total,
                tipo_entrega: tipoEntrega,
                fecha_retiro: fechaRetiroValue,
                notas: `Pedido realizado desde B2B - ${tipoEntrega === 'retiro' ? 'Retiro en depósito' : 'Envío a domicilio'}`
            })
            .select()
            .single();
        
        if (pedidoError) {
            console.error('❌ Error al crear pedido:', pedidoError);
            throw new Error(`Error al procesar el pedido: ${pedidoError.message}`);
        }
        
        console.log('✅ Pedido creado exitosamente:', pedidoData);
        
        // Luego insertar los items
        const itemsParaInsertar = items.map(item => ({
            pedido_id: pedidoData.id,
            cod_articulo: item.cod_articulo,
            nombre: item.nombre,
            cantidad: item.cantidad,
            precio_unitario: item.precio_unitario,
            tipo: item.tipo,
            unidades_por_bulto: item.unidades_por_bulto
        }));
        
        const { data: itemsData, error: itemsError } = await supabase
            .from('pedidos_items')
            .insert(itemsParaInsertar)
            .select();
        
        if (itemsError) {
            console.error('❌ Error al insertar items:', itemsError);
            throw new Error(`Error al procesar los items: ${itemsError.message}`);
        }
        
        console.log('✅ Items insertados exitosamente:', itemsData);
        
        // Mostrar mensaje de éxito
        alert('¡Pedido realizado con éxito!');
        
        // Limpiar carrito
        cart = {};
        actualizarCarrito();
        
        // Cerrar modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('resumenModal'));
        if (modal) {
            modal.hide();
        }
        
    } catch (error) {
        console.error('Error al confirmar compra:', error);
        alert('Error al procesar el pedido. Por favor, inténtalo de nuevo.');
    }
}

// ===== FUNCIONES DE COMPATIBILIDAD =====
function actualizarSelectSafari(selectElement, opciones) {
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    
    // Limpiar opciones existentes
    selectElement.innerHTML = '';
    
    // Agregar nuevas opciones
    opciones.forEach(opcion => {
        const option = document.createElement('option');
        option.value = opcion.valor;
        option.textContent = opcion.texto;
        selectElement.appendChild(option);
    });
    
    if (isSafari) {
        // Forzar re-render en Safari
        selectElement.style.display = 'none';
        selectElement.offsetHeight;
        selectElement.style.display = '';
        selectElement.blur();
        selectElement.focus();
        selectElement.dispatchEvent(new Event('change'));
    } else {
        selectElement.blur();
        selectElement.focus();
        selectElement.dispatchEvent(new Event('change'));
    }
}

// ===== FUNCIÓN DEL SWITCH iOS =====
function toggleSwitch(productoId) {
    const switchElement = document.getElementById(`switch-${productoId}`);
    const labelUnidad = document.getElementById(`label-unidad-${productoId}`);
    const labelBulto = document.getElementById(`label-bulto-${productoId}`);
    
    if (!switchElement || !labelUnidad || !labelBulto) return;
    
    // Obtener información del producto
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;
    
    // Determinar el tipo de variante del producto
    const variante = producto.variantes || 'unidad';
    const soloBulto = variante === 'Bulto';
    const soloUnidad = variante === 'Unidad';
    const ambosTipos = variante === 'ambos' || variante === 'Ambos';
    
    // Si el producto está restringido a un solo tipo, no permitir cambio
    if (soloBulto || soloUnidad) {
        console.log(`Producto ${productoId} solo se vende por ${soloBulto ? 'bulto' : 'unidad'}`);
        return;
    }
    
    // Verificar si ya hay productos en el carrito con tipo diferente
    const itemEnCarrito = cart[productoId];
    if (itemEnCarrito && itemEnCarrito.cantidad > 0) {
        const tipoActual = itemEnCarrito.tipo;
        const nuevoTipo = !switchStates[productoId] ? 'bulto' : 'unidad';
        
        if (tipoActual !== nuevoTipo) {
            // Mostrar mensaje de error
            mostrarMensajeError(`No puedes cambiar el tipo mientras hay productos en el carrito. Primero elimina los productos del carrito.`);
            return;
        }
    }
    
    // Cambiar estado
    switchStates[productoId] = !switchStates[productoId];
    const isBulto = switchStates[productoId];
    

    
    // Actualizar clases CSS
    if (isBulto) {
        switchElement.classList.add('active');
        labelUnidad.classList.remove('active');
        labelBulto.classList.add('active');
        } else {
        switchElement.classList.remove('active');
        labelUnidad.classList.add('active');
        labelBulto.classList.remove('active');
    }
    
    // Actualizar precio si es necesario
    actualizarPrecioPorTipo(productoId, isBulto);
    
    // Actualizar badge de descuento
    actualizarBadgeDescuento(productoId, isBulto);
    
    console.log(`Switch ${productoId} cambiado a: ${isBulto ? 'Bulto' : 'Unidad'}`);
}

function actualizarBadgeDescuento(productoId, esBulto) {
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;
    
    const badgeElement = document.querySelector(`[data-product-id="${productoId}"] .descuento-badge`);
    const imagenContainer = document.querySelector(`[data-product-id="${productoId}"] .producto-imagen`);
    
    if (!imagenContainer) return;
    
    // Mostrar badge solo si hay descuento y está en bulto
    if (producto.descuento && producto.descuento > 0 && esBulto) {
        if (!badgeElement) {
            const badge = document.createElement('span');
            badge.className = 'descuento-badge';
            badge.textContent = `-${producto.descuento}%`;
            imagenContainer.appendChild(badge);
        }
    } else {
        if (badgeElement) {
            badgeElement.remove();
        }
    }
}

function actualizarPrecioPorTipo(productoId, esBulto) {
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;
    
    const precioContainer = document.querySelector(`[data-product-id="${productoId}"] .producto-precio`);
    if (!precioContainer) return;
    
    let precioMostrar = producto.precio;
    let precioOriginal = producto.precio;
    
    // Siempre mostrar precio por unidad
    if (esBulto && producto.unidadesPorBulto > 1) {
        // Calcular precio por unidad del bulto con descuento
        precioOriginal = producto.precio; // Precio unitario original (sin descuento)
        
        if (producto.descuento && producto.descuento > 0) {
            precioMostrar = (producto.precio * producto.unidadesPorBulto * (1 - producto.descuento / 100)) / producto.unidadesPorBulto;
        } else {
            precioMostrar = producto.precio; // Precio unitario normal
        }
    } else {
        // Unidad: precio normal
        precioMostrar = producto.precio;
        precioOriginal = producto.precio;
    }
    
    // Siempre mantener el espacio del precio tachado para evitar movimiento
    if (producto.descuento && producto.descuento > 0 && esBulto) {
        precioContainer.innerHTML = `
            <span class="precio-original">$${precioOriginal.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            <span class="precio-final">$${precioMostrar.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
        `;
    } else {
        precioContainer.innerHTML = `
            <span class="precio-original precio-original-hidden">&nbsp;</span>
            <span class="precio-final">$${precioMostrar.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
        `;
    }
}