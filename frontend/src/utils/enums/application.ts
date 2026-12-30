export const AccessRequestStatus = {
  APPROVED: 'Approved',
  PENDING: 'Pending',
  REJECTED: 'Rejected'
} as const;

export type AccessRequestStatus = (typeof AccessRequestStatus)[keyof typeof AccessRequestStatus];

export const Action = {
  CREATE: 'CREATE',
  READ: 'READ',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  ROLEOVERRIDE: 'ROLEOVERRIDE'
} as const;

export type Action = (typeof Action)[keyof typeof Action];

export const ATSCreateTypes = {
  CLIENT: 'CLIENT',
  CLIENT_ENQUIRY: 'CLIENT_ENQUIRY',
  ENQUIRY: 'ENQUIRY'
} as const;

export type ATSCreateTypes = (typeof ATSCreateTypes)[keyof typeof ATSCreateTypes];

export const BasicResponse = {
  YES: 'Yes',
  NO: 'No',
  UNSURE: 'Unsure'
} as const;

export type BasicResponse = (typeof BasicResponse)[keyof typeof BasicResponse];

export const ButtonMode = {
  BUTTON: 0,
  ICON: 1
} as const;

export type ButtonMode = (typeof ButtonMode)[keyof typeof ButtonMode];

export const FileCategory = {
  COMPRESSED: 'compressed',
  DOC: 'doc',
  EMAIL: 'email',
  FILE: 'file',
  IMAGE: 'image',
  PDF: 'pdf',
  SHAPE: 'shape',
  SPREADSHEET: 'spreadsheet'
} as const;

export type FileCategory = (typeof FileCategory)[keyof typeof FileCategory];

export const GroupName = {
  DEVELOPER: 'DEVELOPER',
  PROPONENT: 'PROPONENT',
  NAVIGATOR: 'NAVIGATOR',
  NAVIGATOR_READ_ONLY: 'NAVIGATOR_READ_ONLY',
  SUPERVISOR: 'SUPERVISOR',
  ADMIN: 'ADMIN'
} as const;

export type GroupName = (typeof GroupName)[keyof typeof GroupName];

export const Initiative = {
  PCNS: 'PCNS',
  ELECTRIFICATION: 'ELECTRIFICATION',
  GENERAL: 'GENERAL',
  HOUSING: 'HOUSING'
} as const;

export type Initiative = (typeof Initiative)[keyof typeof Initiative];

export const Regex = {
  // https://emailregex.com/
  // HTML5 - Modified to require domain of at least 2 characters
  EMAIL: '^[a-zA-Z0-9.!#$%&’*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\\.[a-zA-Z0-9-]{2,})+$'
} as const;

export type Regex = (typeof Regex)[keyof typeof Regex];

export const RouteName = {
  CONTACT: 'contact',
  DEVELOPER: 'developer',
  FORBIDDEN: 'forbidden',
  HOME: 'home',
  LOGIN: 'login',

  // External, under /e/:initiative
  EXT_INITIATIVE: 'ext_initiative',
  EXT_ENQUIRY: 'ext_enquiry',
  EXT_ENQUIRY_CONFIRMATION: 'ext_enquiry_confirmation',
  EXT_ENQUIRY_INTAKE: 'ext_enquiry_intake',
  EXT_GUIDE: 'ext_guide',
  EXT_INTAKE: 'ext_intake',
  EXT_INTAKE_CONFIRMATION: 'ext_intake_confirmation',
  EXT_PROJECT: 'ext_project',
  EXT_PROJECT_ENQUIRY: 'ext_project_enquiry',
  EXT_PROJECT_ENQUIRY_CONFIRMATION: 'ext_project_enquiry_confirmation',
  EXT_PROJECT_INTAKE: 'ext_project_intake',
  EXT_PROJECT_PERMIT: 'ext_project_permit',
  EXT_PROJECT_PERMIT_ADD: 'ext_project_permit_add',
  EXT_PROJECT_PERMIT_ENQUIRY: 'ext_project_permit_enquiry',
  EXT_PROJECT_PERMIT_ENQUIRY_CONFIRMATION: 'ext_project_permit_enquiry_confirmation',
  EXT_PROJECT_RELATED_ENQUIRY: 'ext_project_related_enquiry',

  // Internal, under /i/:initiative
  INT_INITIATIVE: 'int_initiative',
  INT_CONTACT: 'int_contact',
  INT_CONTACT_PAGE: 'int_contact_page',
  INT_ENQUIRY: 'int_enquiry',
  INT_ENQUIRY_NOTE: 'int_enquiry_note',
  INT_PROJECT: 'int_project',
  INT_PROJECT_AUTHORIZATION: 'int_project_authorization',
  INT_PROJECT_ENQUIRY: 'int_project_enquiry',
  INT_PROJECT_ENQUIRY_NOTE: 'int_project_enquiry_note',
  INT_PROJECT_NOTE: 'int_project_note',
  INT_PROJECT_PROPONENT: 'int_project_proponent',
  INT_PROJECT_PROPONENT_PERMIT: 'int_project_proponent_permit',
  INT_USER_MANAGEMENT: 'int_user_management',

  NOT_FOUND: 'not_found',

  OIDC_CALLBACK: 'oidc_callback',
  OIDC_LOGIN: 'oidc_login',
  OIDC_LOGOUT: 'oidc_logout'
} as const;

export type RouteName = (typeof RouteName)[keyof typeof RouteName];

export const IdentityProviderKind = {
  AZUREIDIR: 'azureidir',
  BCEID: 'bceidbasic',
  BCEIDBUSINESS: 'bceidbusiness',
  BCSC: 'bcsc'
} as const;

export type IdentityProviderKind = (typeof IdentityProviderKind)[keyof typeof IdentityProviderKind];

export const Resource = {
  ACCESS_REQUEST: 'ACCESS_REQUEST',
  ACTIVITY_CONTACT: 'ACTIVITY_CONTACT',
  ATS: 'ATS',
  CONTACT: 'CONTACT',
  DOCUMENT: 'DOCUMENT',
  ELECTRIFICATION_PROJECT: 'ELECTRIFICATION_PROJECT',
  ENQUIRY: 'ENQUIRY',
  GENERAL_PROJECT: 'GENERAL_PROJECT',
  HOUSING_PROJECT: 'HOUSING_PROJECT',
  NOTE: 'NOTE',
  PEACH: 'PEACH',
  PERMIT: 'PERMIT',
  REPORTING: 'REPORTING',
  ROADMAP: 'ROADMAP',
  SSO: 'SSO',
  USER: 'USER',
  YARS: 'YARS'
} as const;

export type Resource = (typeof Resource)[keyof typeof Resource];

export const StorageKey = {
  AUTH: 'entrypoint',
  BF_ACCORDION_IDX: 'bf_accordion_idx',
  CHUNK_RELOAD: 'chunk_reload',
  CONFIG: 'config',
  CONTACT_REDIRECT: 'contact_redirect'
} as const;

export type StorageKey = (typeof StorageKey)[keyof typeof StorageKey];

export const ToastTimeout = {
  ERROR: 5000,
  INFO: 3000,
  STICKY: 0,
  SUCCESS: 3000,
  WARNING: 5000
} as const;

export type ToastTimeout = (typeof ToastTimeout)[keyof typeof ToastTimeout];

export const UserSearchParams = {
  FIRST_NAME: 'First name',
  LAST_NAME: 'Last name',
  EMAIL: 'Email'
} as const;

export type UserSearchParams = (typeof UserSearchParams)[keyof typeof UserSearchParams];

export const Zone = {
  EXTERNAL: 'external',
  GLOBAL: 'global',
  INTERNAL: 'internal'
} as const;

export type Zone = (typeof Zone)[keyof typeof Zone];
