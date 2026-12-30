<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, onBeforeMount, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import NoteForm from '@/components/note/NoteForm.vue';
import {
  electrificationProjectService,
  enquiryService,
  generalProjectService,
  housingProjectService,
  noteHistoryService
} from '@/services';
import { useAppStore, useEnquiryStore, useProjectStore } from '@/store';
import { Initiative, Resource } from '@/utils/enums/application';
import { ApplicationStatus } from '@/utils/enums/projectCommon';
import { projectServiceKey, resourceKey } from '@/utils/keys';
import { generalErrorHandler } from '@/utils/utils';

import type { Ref } from 'vue';
import type { DraftableProjectService, Project } from '@/types';

// Props
const {
  enquiryId = undefined,
  projectId = undefined,
  noteHistoryId = undefined
} = defineProps<{
  enquiryId?: string;
  projectId?: string;
  noteHistoryId?: string;
}>();

// Interfaces
interface InitiativeState {
  projectService: DraftableProjectService<Project, unknown>;
  resource: Resource;
}

// Constants
const ELECTRIFICATION_INITIATIVE_ENQUIRY_STATE: InitiativeState = {
  projectService: electrificationProjectService,
  resource: Resource.ENQUIRY
};

const ELECTRIFICATION_INITIATIVE_PROJECT_STATE: InitiativeState = {
  projectService: electrificationProjectService,
  resource: Resource.ELECTRIFICATION_PROJECT
};

const GENERAL_INITIATIVE_ENQUIRY_STATE: InitiativeState = {
  projectService: generalProjectService,
  resource: Resource.ENQUIRY
};

const GENERAL_INITIATIVE_PROJECT_STATE: InitiativeState = {
  projectService: generalProjectService,
  resource: Resource.GENERAL_PROJECT
};

const HOUSING_INITIATIVE_ENQUIRY_STATE: InitiativeState = {
  projectService: housingProjectService,
  resource: Resource.ENQUIRY
};

const HOUSING_INITIATIVE_PROJECT_STATE: InitiativeState = {
  projectService: housingProjectService,
  resource: Resource.HOUSING_PROJECT
};

// State
const activityId: Ref<string | undefined> = ref(undefined);
const loading: Ref<boolean> = ref(true);
const initiativeState: Ref<InitiativeState> = ref(HOUSING_INITIATIVE_PROJECT_STATE);

// Composables
const { t } = useI18n();
const enquiryStore = useEnquiryStore();
const projectStore = useProjectStore();

// Store
const { getEnquiry } = storeToRefs(enquiryStore);
const { getProject } = storeToRefs(projectStore);

// Providers
const provideProjectService = computed(() => initiativeState.value.projectService);
const provideResource = computed(() => initiativeState.value.resource);
provide(resourceKey, provideResource);
provide(projectServiceKey, provideProjectService);

// Actions
const getState = (projectState: InitiativeState, enquiryState: InitiativeState): InitiativeState =>
  enquiryId ? enquiryState : projectState;

onBeforeMount(async () => {
  try {
    switch (useAppStore().getInitiative) {
      case Initiative.ELECTRIFICATION:
        initiativeState.value = getState(
          ELECTRIFICATION_INITIATIVE_PROJECT_STATE,
          ELECTRIFICATION_INITIATIVE_ENQUIRY_STATE
        );
        break;
      case Initiative.GENERAL:
        initiativeState.value = getState(GENERAL_INITIATIVE_PROJECT_STATE, GENERAL_INITIATIVE_ENQUIRY_STATE);
        break;
      case Initiative.HOUSING:
        initiativeState.value = getState(HOUSING_INITIATIVE_PROJECT_STATE, HOUSING_INITIATIVE_ENQUIRY_STATE);
        break;
      default:
        throw new Error(t('views.initiativeStateError'));
    }

    if (!getProject.value && initiativeState.value.projectService && projectId) {
      const project = await initiativeState.value.projectService.getProject({ projectId });
      projectStore.setProject(project);
    }
    if (!getEnquiry.value && enquiryId) {
      const enquiry = await enquiryService.getEnquiry({ enquiryId });
      enquiryStore.setEnquiry(enquiry);
    }

    activityId.value = getEnquiry.value?.activityId || getProject.value?.activityId;

    if (noteHistoryId && activityId.value) {
      const noteHistory = await noteHistoryService.listNoteHistories({ activityId: activityId.value });

      if (enquiryId) enquiryStore.setNoteHistory(noteHistory);
      else if (projectId) projectStore.setNoteHistory(noteHistory);
    }

    loading.value = false;
  } catch (e) {
    generalErrorHandler(e, t('views.i.noteView.noteLoadError'));
  }
});
</script>

<template>
  <div v-if="!loading">
    <NoteForm
      v-if="(projectId && enquiryId) || enquiryId"
      :note-history="enquiryStore.getNoteHistoryById(noteHistoryId)"
      :editable="getEnquiry?.enquiryStatus !== ApplicationStatus.COMPLETED"
    />
    <NoteForm
      v-else-if="projectId"
      :note-history="projectStore.getNoteHistoryById(noteHistoryId)"
      :editable="getProject?.applicationStatus !== ApplicationStatus.COMPLETED"
    />
  </div>
</template>
