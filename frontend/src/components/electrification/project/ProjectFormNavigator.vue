<script setup lang="ts">
import { isAxiosError } from 'axios';
import { storeToRefs } from 'pinia';
import { Form, type GenericObject } from 'vee-validate';
import { computed, nextTick, onMounted, provide, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import ATSInfo from '@/components/ats/ATSInfo.vue';
import { CancelButton, FormNavigationGuard } from '@/components/form';
import ContactCardNavForm from '@/components/form/common/ContactCardNavForm.vue';
import AstNotesPanel from '@/components/form/panel/AstNotesPanel.vue';
import CompanyProjectNamePanel from '@/components/form/panel/CompanyProjectNamePanel.vue';
import ElectrificationPanel from '@/components/form/panel/ElectrificationPanel.vue';
import LocationDescriptionPanel from '@/components/form/panel/LocationDescriptionPanel.vue';
import ProjectDescriptionPanel from '@/components/form/panel/ProjectDescriptionPanel.vue';
import ProjectAreasUpdatedSection from '@/components/form/section/ProjectAreasUpdatedSection.vue';
import RelatedEnquiriesSection from '@/components/form/section/RelatedEnquiriesSection.vue';
import SubmissionStateSection from '@/components/form/section/SubmissionStateSection.vue';
import { Button, Message, useConfirm, useToast } from '@/lib/primevue';
import { atsService, electrificationProjectService, userService } from '@/services';
import { useAppStore, useCodeStore, useFormStore, useProjectStore } from '@/store';
import {
  APPLICATION_STATUS_LIST,
  ATS_ENQUIRY_TYPE_CODE_PROJECT_INTAKE_SUFFIX,
  ATS_MANAGING_REGION
} from '@/utils/constants/projectCommon';
import { ATSCreateTypes, BasicResponse, GroupName, Initiative } from '@/utils/enums/application';
import { ApplicationStatus, FormState, FormType } from '@/utils/enums/projectCommon';
import { formatDate } from '@/utils/formatters';
import { formReadyKey } from '@/utils/keys';
import { scrollToFirstError, setEmptyStringsToNull, toOneOf, toTitleCase } from '@/utils/utils';
import { toTypedSchema } from '@/utils/zodSchema';
import { createProjectFormNavigatorSchema } from '@/validators/electrification/projectFormNavigatorSchema';
import { toContactFormValues } from '@/validators/contact';

import type { Ref } from 'vue';
import type {
  AtsAddressResource,
  AtsClientResource,
  AtsEnquiryResource,
  Contact,
  DeepPartial,
  ElectrificationProject,
  OrgBookOption,
  User
} from '@/types';
import type { FormSchemaType } from '@/validators/electrification/projectFormNavigatorSchema';

// Interfaces
interface AtsCreateResponse {
  atsClientId: number | null | undefined;
  atsEnquiryId: number | null | undefined;
  addedToAts: boolean | undefined;
}

// Props
const { editable = true, project } = defineProps<{
  editable?: boolean;
  project: ElectrificationProject;
}>();

// Constants
const ATS_ENQUIRY_TYPE_CODE = toTitleCase(Initiative.ELECTRIFICATION) + ATS_ENQUIRY_TYPE_CODE_PROJECT_INTAKE_SUFFIX;

// Composables
const { t } = useI18n();
const confirm = useConfirm();
const toast = useToast();

// Store
const projectStore = useProjectStore();
const { codeList } = useCodeStore();
const { getPrimaryActivityContact, getProjectIsCompleted } = storeToRefs(projectStore);
const { getInitiative } = storeToRefs(useAppStore());

// State
const atsCreateType: Ref<ATSCreateTypes | undefined> = ref(undefined);
const formRef: Ref<InstanceType<typeof Form> | null> = ref(null);
// Every top-level section is pre-populated with an empty object (rather than
// leaving the whole thing `undefined`) so the Form can mount immediately --
// the template reads paths like `values.companyProjectName.companyNameRegistered`
// with no optional chaining, which would throw if `values.companyProjectName`
// itself were missing. The real data replaces this via `resetForm()` once it
// loads (see `onMounted`); `isFormReady` (below) hides the form with
// `v-show` until then, purely to avoid a flash of empty fields -- not to gate
// the Form's existence, since vee-validate only applies `initial-values` once,
// at creation.
const initialFormValues: Ref<DeepPartial<FormSchemaType>> = ref({
  contact: {},
  companyProjectName: {},
  electrification: {},
  projectDescription: {},
  locationDescription: {},
  astNotes: {},
  submissionState: {},
  atsInfo: {},
  relatedEnquiries: {},
  projectAreasUpdated: {}
});
const isFormReady: Ref<boolean> = ref(false);
provide(formReadyKey, isFormReady);
const orgBookOptions: Ref<OrgBookOption[]> = ref([]);
const showCancelMessage: Ref<boolean> = ref(false);

const projectFormNavigatorSchema = computed(() => {
  return toTypedSchema(
    createProjectFormNavigatorSchema({
      initiative: getInitiative.value,
      t,
      codeList,
      orgBookOptions: orgBookOptions.value
    })
  );
});

// Actions
async function initializeFormValues(project: ElectrificationProject): Promise<DeepPartial<FormSchemaType>> {
  let assigneeOptions: User[] = [];
  if (project.assignedUserId) assigneeOptions = await userService.searchUsers({ userId: [project.assignedUserId] });

  return {
    contact: toContactFormValues(getPrimaryActivityContact.value),

    companyProjectName: {
      companyIdRegistered: project.companyIdRegistered,
      companyNameRegistered: project.companyNameRegistered,
      projectName: project.projectName ?? undefined
    },

    electrification: {
      bcHydroNumber: project.bcHydroNumber,
      projectType: project.projectType ?? undefined,
      // Stored values come from this form, so they are Yes or No
      hasEpa: (project.hasEpa ?? undefined) as FormSchemaType['electrification']['hasEpa'],
      // The API sends decimals as strings
      megawatts: project.megawatts === null ? null : Number(project.megawatts),
      projectCategory: project.projectCategory,
      bcEnvironmentAssessNeeded: (project.bcEnvironmentAssessNeeded ??
        undefined) as FormSchemaType['electrification']['bcEnvironmentAssessNeeded']
    },

    // Additional Info
    projectDescription: { description: project.projectDescription ?? undefined },

    // Location
    locationDescription: { description: project.locationDescription },

    // Automated Status Tool Notes
    astNotes: { notes: project.astNotes },

    // Submission state
    submissionState: {
      queuePriority: project.queuePriority ?? undefined,
      // Narrowed to the navigator submission types; any other stored type fails validation
      submissionType: project.submissionType as FormSchemaType['submissionState']['submissionType'],
      assignedUser: assigneeOptions[0] ?? null,
      // Unknown stored values are dropped, so the form asks for them again
      applicationStatus: toOneOf(APPLICATION_STATUS_LIST, project.applicationStatus)
    },

    // ATS link
    atsInfo: {
      atsClientId: project.atsClientId,
      atsEnquiryId: project.atsEnquiryId
    },

    // Related enquiries
    relatedEnquiries: { csv: project.relatedEnquiries },

    // Updates
    projectAreasUpdated: {
      addedToAts: project.addedToAts
    }
  };
}

async function createAtsClientEnquiry(): Promise<
  { atsClientId: number; atsEnquiryId: number | undefined } | undefined
> {
  try {
    const address: Partial<AtsAddressResource> = {
      '@type': 'AddressResource',
      primaryPhone: formRef.value?.values.contact.phoneNumber ?? '',
      email: formRef.value?.values?.contact.email ?? ''
    };

    const data = {
      '@type': 'ClientResource',
      address: address,
      firstName: formRef.value?.values.contact.firstName,
      surName: formRef.value?.values.contact.lastName,
      regionName: GroupName.NAVIGATOR,
      optOutOfBCStatSurveyInd: BasicResponse.NO.toUpperCase()
    };

    const submitData: AtsClientResource = setEmptyStringsToNull(data);
    const response = await atsService.createAtsClient(submitData);
    if (response.status === 201) {
      let atsEnquiryId = undefined;
      if (atsCreateType.value === ATSCreateTypes.CLIENT_ENQUIRY)
        atsEnquiryId = await createAtsEnquiry(response.data.clientId);

      if (atsEnquiryId) toast.success(t('i.electrification.projectForm.atsClientEnquiryPushed'));
      else toast.success(t('i.electrification.projectForm.atsClientPushed'));
      return { atsClientId: response.data.clientId, atsEnquiryId: atsEnquiryId };
    }
  } catch (error) {
    toast.error(t('i.electrification.projectForm.atsClientPushError') + ' ' + error);
  }
}

async function createAtsEnquiry(atsClientId: number | null | undefined): Promise<number | undefined> {
  try {
    const ATSEnquiryData: AtsEnquiryResource = {
      '@type': 'EnquiryResource',
      clientId: atsClientId as number,
      contactFirstName: formRef.value?.values.contact.firstName,
      contactSurname: formRef.value?.values.contact.lastName,
      regionName: ATS_MANAGING_REGION,
      subRegionalOffice: GroupName.NAVIGATOR,
      enquiryFileNumbers: [project.activityId],
      enquiryPartnerAgencies: [Initiative.ELECTRIFICATION],
      enquiryMethodCodes: [Initiative.PCNS],
      notes: formRef.value?.values.companyProjectName.projectName,
      enquiryTypeCodes: [ATS_ENQUIRY_TYPE_CODE]
    };
    const response = await atsService.createAtsEnquiry(ATSEnquiryData);
    if (response.status === 201) {
      if (atsCreateType.value === ATSCreateTypes.ENQUIRY)
        toast.success(t('i.electrification.projectForm.atsEnquiryPushed'));
      return response.data.enquiryId;
    }
  } catch (error) {
    toast.success(t('i.electrification.projectForm.atsClientPushed'));
    toast.error(t('i.electrification.projectForm.atsEnquiryPushError') + ' ' + error);
  }
}

async function handleAtsCreate(formValues: AtsCreateResponse) {
  let atsCreateResponse: AtsCreateResponse = {
    atsClientId: formValues.atsClientId,
    atsEnquiryId: formValues.atsEnquiryId,
    addedToAts: formValues.addedToAts
  };

  if (atsCreateType.value === ATSCreateTypes.CLIENT_ENQUIRY) {
    const response = await createAtsClientEnquiry();
    atsCreateResponse.atsClientId = response?.atsClientId;
    atsCreateResponse.atsEnquiryId = response?.atsEnquiryId;
    if (atsCreateResponse.atsEnquiryId && atsCreateResponse.atsClientId) {
      atsCreateResponse.addedToAts = true;
    }
    atsCreateType.value = undefined;
  } else if (atsCreateType.value === ATSCreateTypes.ENQUIRY) {
    atsCreateResponse.atsEnquiryId = await createAtsEnquiry(atsCreateResponse.atsClientId);
    if (atsCreateResponse.atsEnquiryId) {
      atsCreateResponse.addedToAts = true;
    }
    atsCreateType.value = undefined;
  } else if (atsCreateType.value === ATSCreateTypes.CLIENT) {
    const response = await createAtsClientEnquiry();
    atsCreateResponse.atsClientId = response?.atsClientId;
    if (atsCreateResponse.atsEnquiryId && atsCreateResponse.atsClientId) {
      atsCreateResponse.addedToAts = true;
    }
    atsCreateType.value = undefined;
  }

  return atsCreateResponse;
}

function onCancel() {
  formRef.value?.resetForm();
  showCancelMessage.value = true;

  setTimeout(() => {
    document.getElementById('cancelMessage')?.scrollIntoView({ behavior: 'smooth' });
  }, 100);
  setTimeout(() => {
    showCancelMessage.value = false;
  }, 6000);
}

function onInvalidSubmit(e: GenericObject) {
  const errors = Object.keys(e.errors);

  if (errors.includes('contact.firstName')) {
    toast.warn(t('i.electrification.projectForm.basicInfoMissing'));
  }
  scrollToFirstError(e.errors);
}

function onReOpen() {
  confirm.require({
    message: t('i.common.projectForm.confirmReopenMessage'),
    header: t('i.common.projectForm.confirmReopenHeader'),
    acceptLabel: t('i.common.projectForm.reopenAccept'),
    rejectLabel: t('i.common.projectForm.reopenReject'),
    rejectProps: { outlined: true },
    accept: async () => {
      formRef.value?.setFieldValue('submissionState.applicationStatus', ApplicationStatus.IN_PROGRESS);
      const result = await formRef.value?.validate();
      if (result?.valid && result.values) await onSubmit(result.values);
      else if (result) onInvalidSubmit(result);
    }
  });
}

const onSubmit = async (formValues: GenericObject) => {
  try {
    const values = formValues as FormSchemaType;

    // Check for any ATS changes
    // Returns form values if no updates happen
    const atsCreate = await handleAtsCreate({
      atsClientId: values.atsInfo.atsClientId,
      atsEnquiryId: values.atsInfo.atsEnquiryId,
      addedToAts: values.projectAreasUpdated.addedToAts
    });

    // Generate final payload
    const payload: Parameters<typeof electrificationProjectService.patchProject>[0] = {
      projectId: project.projectId,

      // Company and Project Information
      projectName: values.companyProjectName.projectName,
      companyNameRegistered: values.companyProjectName.companyNameRegistered,
      companyIdRegistered: values.companyProjectName.companyIdRegistered,

      // Electrification
      projectType: values.electrification.projectType,
      bcHydroNumber: values.electrification.bcHydroNumber,
      hasEpa: values.electrification.hasEpa,
      megawatts: values.electrification.megawatts,
      bcEnvironmentAssessNeeded: values.electrification.bcEnvironmentAssessNeeded,
      projectCategory: values.electrification.projectCategory,

      // Additional Project Information
      projectDescription: values.projectDescription.description,

      // Additional Location Information
      locationDescription: values.locationDescription.description,

      // AST Notes
      astNotes: values.astNotes.notes,

      // Submission State
      assignedUserId: (values.submissionState.assignedUser as User)?.userId ?? null,
      applicationStatus: values.submissionState.applicationStatus,
      submissionType: values.submissionState.submissionType,
      queuePriority: values.submissionState.queuePriority,

      // ATS
      atsClientId: atsCreate.atsClientId,
      atsEnquiryId: atsCreate.atsEnquiryId,

      // Updates
      addedToAts: atsCreate.addedToAts
    };

    // Update project
    // The API doesn't return related enquiries, so carry them over or the field goes blank after saving
    const { relatedEnquiries } = project;
    const result = { ...(await electrificationProjectService.patchProject(payload)), relatedEnquiries };
    projectStore.setProject(result);

    // Wait a tick for store to propagate
    await nextTick();

    // Reinitialize the form
    formRef.value?.resetForm({
      values: await initializeFormValues(result)
    });

    toast.success(t('i.common.form.savedMessage'));
  } catch (e) {
    if (isAxiosError(e) || e instanceof Error) toast.error(t('i.common.projectForm.failedMessage'), e.message);
  }
};

// Set basic info, clear it if no contact is provided
function setBasicInfo(contact?: Contact) {
  if (!formRef.value) return;

  const updatedContact = {
    contactId: contact?.contactId,
    firstName: contact?.firstName,
    lastName: contact?.lastName,
    phoneNumber: contact?.phoneNumber,
    email: contact?.email,
    contactApplicantRelationship: contact?.contactApplicantRelationship,
    contactPreference: contact?.contactPreference,
    userId: contact?.userId
  };

  // Reset the entire contact object path to trigger reactivity and set the new baseline
  formRef.value.resetField('contact', { value: updatedContact });
}

watch(getPrimaryActivityContact, (newContact, oldContact) => {
  if (newContact?.contactId !== oldContact?.contactId) {
    setBasicInfo(newContact);
  }
});

onMounted(async () => {
  useFormStore().setFormType(FormType.NAVIGATOR);
  useFormStore().setFormState(FormState.UNLOCKED);

  // `formRef` is a template ref, only guaranteed
  // populated once the component has mounted
  formRef.value?.resetForm({ values: await initializeFormValues(project) });
  isFormReady.value = true;
});
</script>

<template>
  <Message
    v-if="showCancelMessage"
    id="cancelMessage"
    severity="warn"
    :closable="false"
    :life="5500"
  >
    {{ t('i.common.form.cancelMessage') }}
  </Message>
  <Form
    v-show="isFormReady"
    v-slot="{ setFieldValue, values }"
    ref="formRef"
    :initial-values="initialFormValues"
    :validation-schema="projectFormNavigatorSchema"
    @invalid-submit="(e) => onInvalidSubmit(e)"
    @submit="onSubmit"
  >
    <FormNavigationGuard v-if="!getProjectIsCompleted" />

    <div class="grid grid-cols-[4fr_1fr] gap-x-9 mt-4">
      <div class="flex flex-col gap-y-9">
        <div class="p-panel px-6 py-4">
          <h2 class="section-header my-0">
            {{ values.companyProjectName.companyNameRegistered }}
          </h2>
          <div class="flex flex-col">
            <span>{{ t('i.electrification.projectForm.submissionDate') }}</span>
            <span class="text-[var(--p-bcblue-900)]">{{ formatDate(project.submittedAt) }}</span>
          </div>
        </div>

        <ContactCardNavForm :form-values="values" />
        <CompanyProjectNamePanel @org-book-options="(e) => (orgBookOptions = e)" />
        <ElectrificationPanel />
        <ProjectDescriptionPanel />
        <LocationDescriptionPanel />
        <AstNotesPanel />
      </div>
      <div class="flex flex-col gap-y-9">
        <SubmissionStateSection />
        <RelatedEnquiriesSection />
        <ATSInfo
          :ats-client-id="values.atsInfo.atsClientId"
          :ats-enquiry-id="values.atsInfo.atsEnquiryId"
          :first-name="values.contact.firstName"
          :last-name="values.contact.lastName"
          :phone-number="values.contact.phoneNumber"
          :email="values.contact.email"
          @ats-info:set-client-id="(atsClientId: number | null) => setFieldValue('atsInfo.atsClientId', atsClientId)"
          @ats-info:set-added-to-ats="
            (addedToATS: boolean) => setFieldValue('projectAreasUpdated.addedToAts', addedToATS)
          "
          @ats-info:create="(value: ATSCreateTypes) => (atsCreateType = value)"
          @ats-info:create-enquiry="atsCreateType = ATSCreateTypes.ENQUIRY"
        />
        <ProjectAreasUpdatedSection />
      </div>
    </div>
    <div class="mt-16">
      <Button
        v-if="!getProjectIsCompleted"
        label="Save"
        type="submit"
        icon="pi pi-check"
        :disabled="!editable"
      />
      <CancelButton
        v-if="!getProjectIsCompleted"
        :editable="editable"
        @clicked="onCancel"
      />
      <Button
        v-if="getProjectIsCompleted"
        label="Re-open submission"
        icon="pi pi-check"
        @click="onReOpen()"
      />
    </div>
  </Form>
</template>
