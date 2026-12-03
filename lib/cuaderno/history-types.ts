export type HistoryFilters = {
  from: string; to: string; zone: string; category: string; type: string;
  state: string; operator: string; q: string;
};
export const emptyHistoryFilters: HistoryFilters = {
  from: "", to: "", zone: "", category: "", type: "", state: "", operator: "", q: "",
};
export type HistoryRecord = {
  id: string; zona_id: string; tipo_id: string; creado_por: string;
  fecha_creacion: string; categoria: string; tipo_nombre: string; ubicacion: string;
  descripcion: string; motivo: string | null; severidad: string | null;
  estado: string; finalizado_por: string | null; fecha_finalizacion: string | null;
  zona_nombre: string; responsable_nombre: string; finalizador_nombre: string | null;
};
export type HistoryEvent = {
  id: string; registro_id: string | null; evento: string; fecha_hora: string;
  operador_id: string; descripcion: string; estado_historico: string | null;
  estado_actual: string | null; responsable_nombre: string;
};
export type HistoryCatalogs = {
  zones: { id: string; name: string }[];
  types: { id: string; name: string; category: string }[];
  operators: { id: string; name: string }[];
};
export type HistoryPage = {
  records: HistoryRecord[]; total: number; page: number; pageSize: number; catalogs: HistoryCatalogs;
};
export type HistoryDetail = { record: HistoryRecord; events: HistoryEvent[] };
