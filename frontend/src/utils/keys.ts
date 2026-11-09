import type { InjectionKey, Ref } from 'vue';

import type { DraftableProjectService, ProjectService } from '@/types';
import type { NavigationPermission } from '@/store/authzStore';
import type { Resource } from '@/utils/enums/application';

// Constants
export const atsEnquiryPartnerAgenciesKey: InjectionKey<Ref<string>> = Symbol();
export const atsEnquiryTypeCodeKey: InjectionKey<Ref<string>> = Symbol();

// Form
export const formReadyKey: InjectionKey<Ref<boolean>> = Symbol();
export const updateLiveNameKey: InjectionKey<(name: string) => void> = Symbol();

// Permissions
export const navigationPermissionKey: InjectionKey<Ref<NavigationPermission>> = Symbol();

// Resources
export const resourceKey: InjectionKey<Ref<Resource>> = Symbol();

// Services
export const projectServiceKey: InjectionKey<Ref<ProjectService<unknown>>> = Symbol();
export const draftableProjectServiceKey: InjectionKey<Ref<DraftableProjectService<unknown, unknown>>> = Symbol();
