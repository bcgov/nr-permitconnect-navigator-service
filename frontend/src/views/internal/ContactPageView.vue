<script setup lang="ts">
import { computed, onBeforeMount, provide, ref, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';

import ContactPage from '@/components/contact/ContactPage.vue';
import { electrificationProjectService, generalProjectService, housingProjectService } from '@/services';
import { useAppStore } from '@/store';
import { Initiative } from '@/utils/enums/application';
import { projectServiceKey } from '@/utils/keys';
import { generalErrorHandler } from '@/utils/utils';

import type { DraftableProjectService, Project } from '@/types';

// Props
const { contactId } = defineProps<{
  contactId: string;
}>();

// Interfaces
interface InitiativeState {
  projectService: DraftableProjectService<Project, unknown>;
}

// Constants
const ELECTRIFICATION_INITIATIVE_STATE: InitiativeState = {
  projectService: electrificationProjectService
};

const GENERAL_INITIATIVE_STATE: InitiativeState = {
  projectService: generalProjectService
};

const HOUSING_INITIATIVE_STATE: InitiativeState = {
  projectService: housingProjectService
};

// Composables
const { t } = useI18n();

// State
const initiativeState: Ref<InitiativeState> = ref(HOUSING_INITIATIVE_STATE);

// Providers
const provideProjectService = computed(() => initiativeState.value.projectService);
provide(projectServiceKey, provideProjectService);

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
  } catch (e) {
    generalErrorHandler(e);
  }
});
</script>

<template>
  <ContactPage :contact-id="contactId" />
</template>
