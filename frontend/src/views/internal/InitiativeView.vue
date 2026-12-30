<script setup lang="ts">
import { computed, onBeforeMount, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import ViewHeader from '@/components/common/ViewHeader.vue';
import SubmissionsNavigator from '@/components/submission/SubmissionsNavigator.vue';
import {
  enquiryService,
  electrificationProjectService,
  generalProjectService,
  housingProjectService,
  noteHistoryService
} from '@/services';
import { useAppStore, useAuthZStore } from '@/store';
import { NavigationPermission } from '@/store/authzStore';
import { Initiative, Resource } from '@/utils/enums/application';
import { BringForwardType } from '@/utils/enums/projectCommon';
import { projectServiceKey, resourceKey } from '@/utils/keys';
import { generalErrorHandler } from '@/utils/utils';

import type { Ref } from 'vue';
import type { BringForward, DraftableProjectService, Enquiry, Project, ProjectStatistics } from '@/types';

// Interfaces
interface InitiativeState {
  headerText: string;
  navigationPermission: NavigationPermission;
  projectService: DraftableProjectService<Project, unknown>;
  resource: Resource;
}

// Composables
const { t } = useI18n();
const authzStore = useAuthZStore();

// Constants
const ELECTRIFICATION_INITIATIVE_STATE: InitiativeState = {
  headerText: t('views.i.initiativeView.electrification.header'),
  navigationPermission: NavigationPermission.INT_ELECTRIFICATION,
  projectService: electrificationProjectService,
  resource: Resource.ELECTRIFICATION_PROJECT
};

const GENERAL_INITIATIVE_STATE: InitiativeState = {
  headerText: t('views.i.initiativeView.general.header'),
  navigationPermission: NavigationPermission.INT_GENERAL,
  projectService: generalProjectService,
  resource: Resource.GENERAL_PROJECT
};

const HOUSING_INITIATIVE_STATE: InitiativeState = {
  headerText: t('views.i.initiativeView.housing.header'),
  navigationPermission: NavigationPermission.INT_HOUSING,
  projectService: housingProjectService,
  resource: Resource.HOUSING_PROJECT
};

// State
const bringForward: Ref<BringForward[]> = ref([]);
const enquiries: Ref<Enquiry[]> = ref([]);
const initiativeState: Ref<InitiativeState> = ref(HOUSING_INITIATIVE_STATE);
const loading: Ref<boolean> = ref(true);
const projects: Ref<Project[]> = ref([]);
const statistics: Ref<ProjectStatistics | undefined> = ref(undefined);

// Providers
const provideProjectService = computed(() => initiativeState.value.projectService);
const provideResource = computed(() => initiativeState.value.resource);
provide(projectServiceKey, provideProjectService);
provide(resourceKey, provideResource);

// Actions
onBeforeMount(async () => {
  try {
    switch (useAppStore().getInitiative) {
      case Initiative.ELECTRIFICATION:
        initiativeState.value = ELECTRIFICATION_INITIATIVE_STATE;
        break;
      case Initiative.GENERAL:
        initiativeState.value = GENERAL_INITIATIVE_STATE;
        break;
      case Initiative.HOUSING:
        initiativeState.value = HOUSING_INITIATIVE_STATE;
        break;
      default:
        throw new Error(t('views.initiativeStateError'));
    }

    [enquiries.value, projects.value, statistics.value, bringForward.value] = await Promise.all([
      enquiryService.searchEnquiries({}),
      initiativeState.value.projectService.listProjects(),
      initiativeState.value.projectService.getProjectStatistics({}),
      noteHistoryService.listBringForwards({ bringForwardState: BringForwardType.UNRESOLVED })
    ]);
    loading.value = false;
  } catch (e) {
    generalErrorHandler(e);
  }
});
</script>

<template>
  <div v-if="!loading">
    <ViewHeader :header="initiativeState.headerText" />
    <SubmissionsNavigator
      v-if="authzStore.canNavigate(initiativeState?.navigationPermission)"
      v-model:bring-forward="bringForward"
      v-model:enquiries="enquiries"
      v-model:projects="projects"
      v-model:statistics="statistics"
    />
  </div>
</template>
