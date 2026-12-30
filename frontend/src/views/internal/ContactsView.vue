<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { onBeforeMount, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import ViewHeader from '@/components/common/ViewHeader.vue';
import ContactsProponentsList from '@/components/contact/ContactsProponentsList.vue';
import { Tab, Tabs, TabList, TabPanel, TabPanels } from '@/lib/primevue';
import { contactService } from '@/services';
import { useAppStore } from '@/store';
import { generalErrorHandler } from '@/utils/utils';

import type { Ref } from 'vue';
import type { Contact } from '@/types';

// Composables
const { t } = useI18n();

// Store
const { getInitiative } = storeToRefs(useAppStore());

// State
const contacts: Ref<Contact[]> = ref([]);
const loading: Ref<boolean> = ref(true);

// Actions
function removeContact(contact: Contact) {
  const idx = contacts.value.findIndex((c) => c.contactId === contact.contactId);
  if (idx !== -1) contacts.value.splice(idx, 1);
}

onBeforeMount(async () => {
  try {
    contacts.value = (
      await contactService.searchContacts({
        initiative: getInitiative.value,
        includeActivities: true,
        hasActivity: true
      })
    ).filter((x) => x.activityContact?.length);

    loading.value = false;
  } catch (e) {
    generalErrorHandler(e);
  }
});
</script>

<template>
  <ViewHeader :header="t('views.i.contactsView.contactsHeader')" />
  <Tabs
    v-if="!loading"
    :value="0"
  >
    <TabList>
      <Tab :value="0">{{ t('views.i.contactsView.proponentsTab') }}</Tab>
    </TabList>
    <TabPanels>
      <TabPanel :value="0">
        <ContactsProponentsList
          :loading="loading"
          :contacts="contacts"
          @contact-deleted="removeContact"
        />
      </TabPanel>
    </TabPanels>
  </Tabs>
</template>
