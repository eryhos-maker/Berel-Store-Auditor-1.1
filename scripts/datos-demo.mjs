// Datos inventados para el simulador y las pruebas (el repo es público: aquí no van nombres completos reales).
// El reparto de titulares por lado es el del mapa vigente: 17 lados de Mairani y 11 de Esteban.
const TITULARES = {
  A: ['V1', 'V1', 'V6', 'V1', 'V2', 'V2', 'V7', 'V7', 'V3', 'V3', 'V4', 'V4', 'V6', 'V5'],
  B: ['V1', 'V1', 'V2', 'V2', 'V7', 'V7', 'V3', 'V3', 'V4', 'V4', 'V5', 'V5', 'V5', 'V5'],
};
const SUPERVISOR = { V1: 'Mairani', V2: 'Mairani', V3: 'Mairani', V4: 'Mairani', V5: 'Esteban', V6: 'Esteban', V7: 'Esteban' };
const nombre = v => `Vendedor ${v.slice(1)} Prueba`;

export function cargarDemo(ctx) {
  ctx.agregarFilas_('MM_Vendedores', Object.entries(SUPERVISOR).map(([v, s]) => ({ 'Nómina': v, Nombre: nombre(v), Horas: 8, Supervisor: s, Activo: 'Sí' })));
  ctx.agregarFilas_('MM_Muebles', ['A', 'B'].flatMap(lado => TITULARES[lado].map((v, i) => ({
    'Número': `M-${i + 1}${lado}`, 'Ubicación': 'Lateral', Tipo: 'Góndola', Familias: `FAMILIA ${i + 1}${lado}`, Tramos: 2, Titular: nombre(v), Activo: 'Sí',
  }))));
  ctx.agregarFilas_('MM_Auditores', ['Esteban', 'Gabriel', 'Itzel', 'Mairani'].map((n, i) => ({ 'Nómina': `A${i}`, Nombre: n, Activo: 'Sí' })));
  const tiendas = ['Centro de Color', ...['Zinacantepec', 'Tepeji', 'Jilotepec', 'Atlacomulco', 'Jocotitlán', 'San Francisco', 'Canalejas'].map(t => `Berel ${t}`)];
  ctx.agregarFilas_('Tiendas', tiendas.map((t, i) => ({ ID: `T${i}`, Nombre: t, Sucursal: t, 'Almacén': `A${i}`, Activo: 'Sí' })));
  ctx.agregarFilas_('Personal', [
    ...tiendas.map((t, i) => ({ ID: `P${i}`, Nombre: `Encargado ${t}`, Rol: 'Gerente', 'Nómina': i, Departamento: `Encargado Supervisor de Berel · ${t}`, Activo: 'Sí' })),
    { ID: 'P90', Nombre: 'Encargado anterior', Rol: 'Gerente', 'Nómina': 90, Departamento: 'Encargado Supervisor de Berel · Berel Zinacantepec', Activo: 'No' },
  ]);
  ctx.setup();
}
