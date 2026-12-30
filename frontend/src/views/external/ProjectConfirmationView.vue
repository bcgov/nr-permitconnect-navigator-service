<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { onBeforeMount, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { Message } from '@/lib/primevue';
import { electrificationProjectService, generalProjectService, housingProjectService } from '@/services';
import { useAppStore } from '@/store';
import { Initiative, RouteName } from '@/utils/enums/application';
import { generalErrorHandler } from '@/utils/utils';

import type { Ref } from 'vue';
import type { Project, ProjectService } from '@/types';

// Props
const { projectId } = defineProps<{
  projectId: string;
}>();

// Interfaces
interface InitiativeState {
  backTo: string;
  message: string;
  projectService: ProjectService<Project>;
}

// Composables
const { t } = useI18n();

// Constants
const ELECTRIFICATION_INITIATIVE_STATE: InitiativeState = {
  backTo: t('views.e.projectConfirmationView.electrification.backTo'),
  message: t('views.e.projectConfirmationView.message', {
    navigator: t('views.e.projectConfirmationView.navigator.electrification')
  }),
  projectService: electrificationProjectService
};

const GENERAL_INITIATIVE_STATE: InitiativeState = {
  backTo: t('views.e.projectConfirmationView.general.backTo'),
  message: t('views.e.projectConfirmationView.message', {
    navigator: t('views.e.projectConfirmationView.navigator.general')
  }),
  projectService: generalProjectService
};

const HOUSING_INITIATIVE_STATE: InitiativeState = {
  backTo: t('views.e.projectConfirmationView.housing.backTo'),
  message: t('views.e.projectConfirmationView.message', {
    navigator: t('views.e.projectConfirmationView.navigator.housing')
  }),
  projectService: housingProjectService
};

// Store
const { getInitiative } = storeToRefs(useAppStore());

// State
const activityId: Ref<string | undefined> = ref(undefined);
const initiativeState: Ref<InitiativeState> = ref(HOUSING_INITIATIVE_STATE);

// Actions
onBeforeMount(async () => {
  try {
    switch (getInitiative.value) {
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

    activityId.value = (await initiativeState.value.projectService.getProject({ projectId })).activityId;
  } catch (e) {
    generalErrorHandler(e);
  }
});
</script>

<template>
  <div>
    <h2>{{ t('views.e.projectConfirmationView.header') }}</h2>
    <Message
      severity="success"
      :closable="false"
    >
      {{ t('views.e.projectConfirmationView.success') }}
    </Message>
    <h3 class="inline-block my-7 mr-2">{{ t('views.e.projectConfirmationView.projectId') }}</h3>
    <router-link
      :to="{
        name: RouteName.EXT_PROJECT,
        params: { projectId: projectId }
      }"
    >
      <span class="text-2xl">{{ activityId }}</span>
    </router-link>
    <div>
      {{ initiativeState.message }}
    </div>
    <div class="mt-6">
      <router-link :to="{ name: RouteName.EXT_INITIATIVE }">
        {{ initiativeState.backTo }}
      </router-link>
    </div>
  </div>
</template>
