/**
 * Datos de Tasker ya mapeados para las pantallas (Reportar y Seguimiento).
 * Lo que llega de FaceClass/Taskr pasa por los mapeadores de taskerApi.ts.
 */

export interface TaskerUserRef {
  id: number;
  name: string;
}

export interface TaskerClient {
  id: number;
  name: string;
  phone: string;
  code?: string | null;
}

export interface TaskerState {
  id: number;
  name: string;
  /** Hex "#RRGGBB" configurado en Tasker; puede faltar o venir mal formado. */
  color: string;
}

export interface TaskerTag {
  id: number;
  name: string;
  category: { name: string };
}

export interface TaskerAddress {
  title: string;
  province: string;
  city: string;
  sector: string;
  zone: string;
  street: string;
  streetNumber: string;
  building: string;
  apartmentNumber: string;
  latitude: number | string | null;
  longitude: number | string | null;
  referenceToArrive: string;
  whoReceives: string;
  restrictions: string;
  // Lo que agrega la ventana "Seleccionar Ubicación" de Reportar Avería; el
  // ticket abierto de Seguimiento no los trae.
  id?: number;
  order?: number;
  selected?: boolean;
  postalCode?: string;
  /** formatTaskerAddress del borrador ("Calle Número, Zona, …"). */
  formattedAddress?: string;
  /** formatted_address del último resultado de Google. */
  address?: string;
  location?: { lat: number; lng: number };
}

/**
 * Dirección de la lista de Reportar: siempre con id, order y selected.
 * `locked`: es la predeterminada del cliente (se elige, no se edita ni se
 * borra). `fromClient`: vino del cliente (false = la agregó el usuario). Las
 * del cliente que no son la predeterminada se editan y borran como las
 * agregadas, pero solo en este reporte: nada se guarda en el cliente.
 */
export type TaskerReportAddress = TaskerAddress & {
  id: number;
  order: number;
  selected: boolean;
  locked: boolean;
  fromClient: boolean;
};

/**
 * Dirección registrada de un cliente de Tasker. `isDefault`: la predeterminada
 * (una sola; sin ninguna marcada, lo es la primera).
 */
export type TaskerClientAddress = TaskerAddress & { id: number; isDefault?: boolean };

/**
 * Config de Tasker de la compañía activa, sacada de `data.taskrCompany` de
 * chooseschool (ver mapTaskerCompanyConfig). Los labels llevan los nombres de
 * company.settings de Tasker.
 */
export interface TaskerCompanyConfig {
  /** taskrCompany presente en chooseschool (null = escuela no conectada). */
  connected: boolean;
  /**
   * settings.isFailureReport: el reporte lleva averías (obligatorias) y la
   * descripción es opcional.
   */
  appliesFault: boolean;
  /** Título de la opción y la pantalla; null o vacío → "Reportar Servicio". */
  failureReportMenuLabel: string | null;
  /** Título del bloque de averías; null o vacío → "Averías". */
  failureReportLabel: string | null;
  /** Título de la tarjeta del cliente; null o vacío → "Cliente". */
  clientLabel: string | null;
  showClientCode?: boolean;
}

/** Cliente asignado al usuario en Tasker (`data.taskrClients` de chooseschool). */
export interface TaskerUserClient {
  id: number;
  name: string;
  code?: string | null;
  /**
   * La predeterminada ya resuelta: defaultAddress del cliente o, si viene
   * null o vacía, la primera de addresses. Es la misma que va primera en
   * `addresses` con `isDefault: true`. null = el cliente no tiene direcciones.
   */
  defaultAddress: TaskerClientAddress | null;
  addresses: TaskerClientAddress[];
}

/** Config y clientes de Tasker de la sesión (store + AsyncStorage). */
export interface TaskerSession {
  config: TaskerCompanyConfig;
  clients: TaskerUserClient[];
}

/** Avería del catálogo (acción de GET /taskr/actions). */
export interface TaskerFaultAction {
  id: number;
  name: string;
  /** null = aplica a cualquier cliente. */
  clientId: number | null;
}

/** Borrador de la ventana "Seleccionar Ubicación": todo texto. */
export interface TaskerAddressDraft {
  title: string;
  province: string;
  city: string;
  sector: string;
  zone: string;
  street: string;
  streetNumber: string;
  building: string;
  apartmentNumber: string;
  referenceToArrive: string;
  whoReceives: string;
  restrictions: string;
  /** Sin campo visible: solo lo llena Google. */
  postalCode: string;
}

/** Campos opcionales de la ventana de dirección según la compañía. */
export interface TaskerAddressConfig {
  showWhoReceives: boolean;
  showRestrictions: boolean;
}

/**
 * Autor de un comentario. En Seguimiento `name` ya viene resuelto con
 * getTaskerCommentAuthorName (puede ser el externalUserName de la tarea).
 */
export interface TaskerCommentAuthor {
  id?: number | null;
  name: string;
}

export interface TaskerComment {
  id: number;
  addUser: TaskerCommentAuthor;
  createdDate: string;
  comment: string;
  /**
   * Adjuntos del comentario: URLs del servidor (Seguimiento, ver
   * buildTaskrFileUrl) o data-URIs (Reportar, todavía sin enviar).
   */
  images: string[];
  /** Creado en este dispositivo y todavía sin enviar. */
  isLocal?: boolean;
}

/** Lo que devuelve la ventana "Agregar / Editar comentario". */
export interface TaskerCommentDraft {
  text: string;
  /**
   * Adjuntos nuevos y, al editar, los que ya tenía el comentario (ver
   * commentImagesToAttachments). Al guardar se manda `dataUri` de cada uno.
   */
  attachments: TaskerAttachment[];
}

export interface TaskerCoordinates {
  latitude: number;
  longitude: number;
}

export interface TaskerActivity {
  id: number;
  /** "state" = cambio de estado; hay otros tipos (p. ej. "assignedUser"). */
  type: string;
  action: string;
  message: string;
  beginDate: string;
  endDate: string | null;
  /**
   * Quién hizo el cambio; null si Taskr no lo trae. Nunca se muestra tal
   * cual: ver getActivityActorName (la cuenta del puente no aparece).
   */
  user: { id: number | null; name: string } | null;
  /** Duración ya calculada por Tasker ("1d 1h 8m 4s"); null si sigue abierta. */
  time: string | null;
  coordinates: TaskerCoordinates | null;
}

export interface TaskerPriority {
  id: number;
  name: string;
  color: string;
}

/** Un ticket de GET /taskr/tasks (tarjetas del selector de Seguimiento). */
export interface TaskerTaskSummary {
  id: number;
  createdDate: string;
  /** Descripción de la avería ("" si no viene). */
  action: string;
  stateId: number;
  state: TaskerState;
  client: TaskerClient | null;
  assignedUser: TaskerUserRef | null;
  priority: TaskerPriority | null;
  /** Vencimiento (texto de Taskr); null si no viene. */
  dueDate: string | null;
  /** address.province de la tarea ("" si no viene). */
  province: string;
}

/** Marca de una acción en Tasker: hecha, pendiente o marcada en rojo. */
export type TaskerCheckState = "checked" | "unchecked" | "indeterminate";

/**
 * Evaluación de una acción tal como viene en taskList[].taskState. Taskr trae
 * más campos; la fila solo muestra el nombre.
 */
export interface TaskerTaskListState {
  id: number;
  name: string;
}

/**
 * Elemento de taskList[] del detalle. La app no marca (isChecked es del
 * técnico); en Revisión sí evalúa (taskStateId). Taskr trae más campos
 * (userId, priority…); se ignoran.
 */
export interface TaskerTaskListItem {
  /** null si Taskr no trae un id numérico. */
  id: number | null;
  text: string;
  order: number | null;
  /** Valor desconocido o ausente → "unchecked". */
  isChecked: TaskerCheckState;
  /** Cuándo se marcó; null si no viene. */
  checkedDate: string | null;
  /**
   * Título de grupo, no una acción: sin marca ni fecha y fuera del progreso
   * (etaskr-mobile Tabs/Actions.js:165 y constants/Utils.js:475). Solo
   * `true` cuenta; cualquier otro valor → false.
   */
  isDisabled: boolean;
  /** Evaluación elegida (GET /taskr/taskStates); null = sin evaluar. */
  taskStateId: number | null;
  /** Lo que trae Taskr de esa evaluación; null si no viene con nombre. */
  taskState: TaskerTaskListState | null;
}

/**
 * Opción de evaluación de una acción (GET /taskr/taskStates, por compañía).
 * Las tres banderas solo valen con `true`.
 */
export interface TaskerTaskState {
  id: number;
  name: string;
  /** Pide comentario o imagen para guardar. */
  requiresComment: boolean;
  /** Al guardar se envía startDate = ahora. */
  requiresDate: boolean;
  /** Muestra el bloque "Imágenes"; sin él no se envían adjuntos. */
  suggestImage: boolean;
}

/** Detalle de GET /taskr/tasks/{id} (Seguimiento). */
export interface TaskerTask {
  id: number;
  createdDate: string;
  /** Descripción de la avería. */
  action: string;
  stateId: number;
  state: TaskerState;
  /** Cuenta que creó la tarea (la de la app). Decide el autor de los comentarios. */
  addUserId: number | null;
  /** Quién la pidió: "Solicitado por". */
  externalUserName: string;
  assignedUser: TaskerUserRef | null;
  client: TaskerClient | null;
  priority: TaskerPriority | null;
  tags: TaskerTag[];
  address: TaskerAddress | null;
  /** taskList[] (acciones/averías), ya ordenadas por `order`. */
  faults: TaskerTaskListItem[];
  comments: TaskerComment[];
  activities: TaskerActivity[];
}

/** Qué pide el formulario de Reportar según la compañía (getTaskerFormRules). */
export interface TaskerFormRules {
  showFaults: boolean;
  faultsRequired: boolean;
  descriptionRequired: boolean;
}

/**
 * Adjunto local de un comentario (Reportar Avería y Seguimiento), todavía sin
 * subir: fotos (comprimidas a JPEG), videos (comprimidos a mp4 540p) o
 * cualquier otro archivo tal cual.
 */
export interface TaskerAttachment {
  id: string;
  name: string;
  mimeType: string;
  /** "data:<mime>;base64,…": lo que se manda tal cual en `images`. */
  dataUri: string;
  size?: number;
}

export interface TaskerReportErrors {
  faults?: string;
  description?: string;
  address?: string;
}

/** Dirección del cuerpo de POST /taskr/tasks: solo estos campos. */
export interface TaskrTaskAddress {
  title: string;
  province: string;
  city: string;
  zone: string;
  sector: string;
  street: string;
  streetNumber: string;
  building: string;
  apartmentNumber: string;
  postalCode: string;
  address: string;
  formattedAddress: string;
  referenceToArrive: string;
  whoReceives: string;
  restrictions: string;
  /** Las tres van juntas o no van (un null cancela la tarea en Taskr). */
  latitude?: number;
  longitude?: number;
  location?: { lat: number; lng: number };
}

export interface TaskrTaskComment {
  /** Siempre presente ("" si solo trae adjuntos): sin ella Taskr cancela todo. */
  comment: string;
  /** Data URIs completos ("data:<mime>;base64,…"). */
  images: string[];
  taskListId: null;
}

/** Posición del teléfono al enviar el reporte (no la de la dirección elegida). */
export interface TaskerDevicePosition {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
}

/** Elemento de `coordinates` en POST /taskr/tasks; sin precisión, sin la clave. */
export interface TaskrTaskCoordinate {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

/** Cuerpo de POST /taskr/tasks (buildTaskrTaskBody). */
export interface TaskrTaskBody {
  clientId: number;
  action: string;
  actionIds?: number[];
  address?: TaskrTaskAddress;
  taskComments?: TaskrTaskComment[];
  coordinates?: TaskrTaskCoordinate[];
}

/** Estados de la tarea que la app puede poner desde Revisión: Completada (5) e Incompleta (9). */
export type TaskerReviewStateId = 5 | 9;

/** Comentario del PATCH /taskr/tasks/{id}. */
export interface TaskrPatchComment {
  /** Siempre presente ("" si solo trae adjuntos). */
  comment: string;
  /** Data URIs completos ("data:<mime>;base64,…"). */
  images: string[];
  /** Acción evaluada; null en los comentarios normales y de cambio de estado. */
  taskListId: number | null;
}

/** Evaluación de una acción en el PATCH. */
export interface TaskrPatchListItem {
  id: number;
  taskStateId: number;
  /** Solo si el taskState tiene requiresDate: "YYYY-MM-DD HH:mm:ss" (hora RD). */
  startDate?: string;
}

/**
 * Cuerpo de PATCH /taskr/tasks/{id} (patchTaskerTask): comentarios,
 * evaluaciones y/o cambio de estado. `stateId` siempre número (5 o 9).
 */
export interface TaskrPatchBody {
  list?: TaskrPatchListItem[];
  stateId?: TaskerReviewStateId;
  taskComments: TaskrPatchComment[];
  taskCommentsD?: number[];
}

/** Cuerpo de PATCH /taskr/tasks/{id} para agregar un comentario (buildTaskrCommentBody). */
export type TaskrCommentBody = Pick<TaskrPatchBody, "taskComments">;
