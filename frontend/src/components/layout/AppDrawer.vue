<script setup lang="ts">
import StyleClass from 'primevue/styleclass';
import { computed, ref, watchEffect } from 'vue';

import contacts from '@/assets/images/contacts.svg';
import developer from '@/assets/images/developer.svg';
import electrificationBold from '@/assets/images/electrification_bold.svg';
import generalBold from '@/assets/images/general_bold.svg';
import help from '@/assets/images/help.svg';
import home from '@/assets/images/home.svg';
import housingBold from '@/assets/images/housing_bold.svg';
import submissions from '@/assets/images/submissions.svg';
import userManagement from '@/assets/images/user_management.svg';
import { Button, Drawer } from '@/lib/primevue';
import { useAppStore, useAuthZStore, useFeatureStore } from '@/store';
import { NavigationPermission } from '@/store/authzStore';
import { PCNS_CONTACT } from '@/utils/constants/application';
import { HOUSING_ASSISTANCE } from '@/utils/constants/housing';
import { Initiative, RouteName } from '@/utils/enums/application';

import type { ComputedRef, Ref } from 'vue';
import type { RouteParamsRaw } from 'vue-router';
import type { CallbackFn } from '@/types';

// Types
interface DrawerItem {
  icon?: string;
  label: string;
  route?: RouteName;
  params?: RouteParamsRaw;
  href?: string;
  func?: CallbackFn;
  public?: boolean;
  access?: NavigationPermission | NavigationPermission[];
  items?: DrawerItem[];
  mailTo?: string;
}

// Constants
const DEVELOPER_ITEM: DrawerItem = {
  icon: developer,
  label: 'Developer',
  route: RouteName.DEVELOPER,
  access: NavigationPermission.DEVELOPER
};

const HOME_ITEM: DrawerItem = {
  icon: home,
  label: 'Home',
  route: RouteName.HOME,
  public: true
};

// Composables
const vStyleclass = StyleClass;

// Store
const appStore = useAppStore();
const authzStore = useAuthZStore();
const featureStore = useFeatureStore();

// State
const visible: Ref<boolean> = ref(false);
const items: Ref<DrawerItem[]> = ref([]);

const permittedItems: ComputedRef<DrawerItem[]> = computed(() =>
  items.value
    .filter((item) => item.public || (item.access && authzStore.canNavigate(item.access)))
    .map((item) => ({
      ...item,
      items: item.items?.filter(
        (subItem) => subItem.public || (subItem.access && authzStore.canNavigate(subItem.access))
      )
    }))
);

// Drawer links are used from pages outside the initiative tree, so the param can't be inherited
const initiativeParams = (): RouteParamsRaw => ({ initiative: appStore.getInitiative.toLowerCase() });

const getSubmissionsItem = (access: NavigationPermission): DrawerItem => ({
  icon: submissions,
  label: 'Submissions',
  route: RouteName.INT_INITIATIVE,
  params: initiativeParams(),
  access
});

const getContactsItem = (): DrawerItem => ({
  icon: contacts,
  label: 'Contacts',
  route: RouteName.INT_CONTACT,
  params: initiativeParams(),
  access: NavigationPermission.INT_CONTACT
});

const getUserManagementItem = (): DrawerItem => ({
  icon: userManagement,
  label: 'User Management',
  route: RouteName.INT_USER_MANAGEMENT,
  params: initiativeParams(),
  access: NavigationPermission.INT_USER_MANAGEMENT
});

const getHelpItem = (permission: NavigationPermission, hasUserGuide = false): DrawerItem => {
  const helpItems: DrawerItem[] = [];

  if (hasUserGuide) {
    helpItems.push({
      label: 'User Guide',
      route: RouteName.EXT_GUIDE,
      params: initiativeParams(),
      access: [permission]
    });
  }

  helpItems.push(
    {
      label: 'Report a problem',
      mailTo: `mailto:${PCNS_CONTACT.email}?subject=${PCNS_CONTACT.subject}`,
      public: true
    },
    {
      label: 'Contact a Navigator',
      mailTo: `mailto:${HOUSING_ASSISTANCE.email}?subject=${HOUSING_ASSISTANCE.subject}`,
      access: [permission]
    }
  );

  return {
    icon: help,
    label: 'Help',
    items: helpItems,
    public: true
  };
};

// Actions
watchEffect(() => {
  if (appStore.getInitiative === Initiative.ELECTRIFICATION) {
    items.value = [
      HOME_ITEM,
      {
        icon: electrificationBold,
        label: 'Electrification',
        items: [
          {
            label: 'Submit an electrification project',
            route: RouteName.EXT_INTAKE,
            params: initiativeParams(),
            access: NavigationPermission.EXT_ELECTRIFICATION
          },
          {
            label: 'Submit general enquiries',
            route: RouteName.EXT_ENQUIRY_INTAKE,
            params: initiativeParams(),
            access: NavigationPermission.EXT_ELECTRIFICATION
          }
        ],
        access: [NavigationPermission.EXT_ELECTRIFICATION]
      },
      getSubmissionsItem(NavigationPermission.INT_ELECTRIFICATION),
      getContactsItem(),
      getUserManagementItem(),
      DEVELOPER_ITEM,
      getHelpItem(NavigationPermission.EXT_ELECTRIFICATION)
    ];
  } else if (appStore.getInitiative === Initiative.GENERAL) {
    items.value = [
      HOME_ITEM,
      {
        icon: generalBold,
        label: 'General',
        items: [
          {
            label: 'Submit a general project',
            route: RouteName.EXT_INTAKE,
            params: initiativeParams(),
            access: NavigationPermission.EXT_GENERAL
          },
          {
            label: 'Submit general enquiries',
            route: RouteName.EXT_ENQUIRY_INTAKE,
            params: initiativeParams(),
            access: NavigationPermission.EXT_GENERAL
          }
        ],
        access: [NavigationPermission.EXT_GENERAL]
      },
      getSubmissionsItem(NavigationPermission.INT_GENERAL),
      getContactsItem(),
      getUserManagementItem(),
      DEVELOPER_ITEM,
      getHelpItem(NavigationPermission.EXT_GENERAL, true)
    ];
  } else if (appStore.getInitiative === Initiative.HOUSING) {
    items.value = [
      HOME_ITEM,
      {
        icon: housingBold,
        label: 'Housing',
        items: [
          {
            label: 'Submit a housing project',
            route: RouteName.EXT_INTAKE,
            params: initiativeParams(),
            access: NavigationPermission.EXT_HOUSING
          },
          {
            label: 'Submit general enquiries',
            route: RouteName.EXT_ENQUIRY_INTAKE,
            params: initiativeParams(),
            access: NavigationPermission.EXT_HOUSING
          }
        ],
        access: [NavigationPermission.EXT_HOUSING]
      },
      getSubmissionsItem(NavigationPermission.INT_HOUSING),
      getContactsItem(),
      getUserManagementItem(),
      DEVELOPER_ITEM,
      // TODO: temporary, prod-only via features-prod.json
      ...(featureStore.isMetabaseDashboardEnabled
        ? [
            {
              icon: submissions,
              label: 'Dashboard',
              href: 'https://pcns-metabase.apps.silver.devops.gov.bc.ca/dashboard/5-main-dashboard',
              access: NavigationPermission.INT_HOUSING
            }
          ]
        : []),
      getHelpItem(NavigationPermission.EXT_HOUSING, true)
    ];
  } else {
    items.value = [HOME_ITEM, DEVELOPER_ITEM];
  }
});
</script>

<template>
  <Button
    label="Menu"
    outlined
    class="hover-color"
    @click="visible = true"
  >
    <span class="hidden md:inline">Menu</span>
    <font-awesome-icon icon="fa-solid fa-bars" />
  </Button>
  <Drawer
    v-model:visible="visible"
    position="right"
  >
    <template #container="{ closeCallback }">
      <div class="flex flex-col h-full">
        <div class="flex items-center justify-between px-4 pt-4 shrink-0 mb-3">
          <span>
            <Button
              type="button"
              label="Close"
              icon="pi pi-times"
              rectangle
              variant="outlined"
              class="hover-color"
              @click="closeCallback"
            ></Button>
          </span>
        </div>
        <div class="overflow-y-auto">
          <ul class="list-none p-0 m-0">
            <li
              v-for="item in permittedItems"
              :key="item.label"
              class="overflow-hidden"
            >
              <Button
                v-if="item.href"
                as="a"
                :href="item.href"
                target="_blank"
                rel="noopener noreferrer"
                text
                class="no-underline inline-flex items-center mt-2 cursor-pointer hover-color wide-button"
                @click="closeCallback"
              >
                <img
                  class="w-7 h-8"
                  :src="item.icon"
                  alt=""
                  aria-hidden="true"
                />
                <span class="font-medium">{{ item.label }}</span>
              </Button>
              <router-link
                v-else
                v-slot="{ navigate }"
                :to="{ name: item.route ?? RouteName.HOME, params: item.params }"
                custom
              >
                <Button
                  v-styleclass="{
                    selector: '@next',
                    enterFromClass: 'hidden',
                    enterActiveClass: 'animate-slidedown',
                    leaveToClass: 'hidden',
                    leaveActiveClass: 'animate-slideup'
                  }"
                  text
                  class="no-underline inline-flex items-center mt-2 cursor-pointer hover-color wide-button"
                  tabindex="0"
                  :aria-expanded="item.items ? 'false' : undefined"
                  @click="
                    () => {
                      if (item.route) navigate();
                      if (!item.items) closeCallback();
                    }
                  "
                  @keydown.enter="
                    () => {
                      if (item.route) navigate();
                      if (!item.items) closeCallback();
                    }
                  "
                >
                  <img
                    class="w-7 h-8"
                    :src="item.icon"
                    alt=""
                    aria-hidden="true"
                  />
                  <span class="font-medium">{{ item.label }}</span>
                  <i
                    v-if="item.items"
                    class="pi pi-chevron-down ml-auto"
                    aria-hidden="true"
                  ></i>
                </Button>
              </router-link>

              <ul
                v-if="item.items"
                class="list-none py-0 pl-4 hidden overflow-y-hidden transition-all duration-[400ms] ease-in-out"
              >
                <li
                  v-for="subItem in item.items"
                  :key="subItem.label"
                  class="my-3"
                >
                  <Button
                    v-if="subItem.mailTo"
                    class="no-underline hover-color wide-button"
                    :href="subItem.mailTo"
                    text
                    as="a"
                    @click="closeCallback"
                  >
                    <span class="font-medium">{{ subItem.label }}</span>
                  </Button>
                  <router-link
                    v-else
                    v-slot="{ href, navigate }"
                    :to="{ name: subItem.route ?? RouteName.HOME, params: subItem.params }"
                    custom
                  >
                    <Button
                      class="no-underline hover-color wide-button"
                      :href="href"
                      text
                      @click="
                        () => {
                          if (subItem.route) navigate();
                          closeCallback();
                        }
                      "
                    >
                      <span class="font-medium">{{ subItem.label }}</span>
                    </Button>
                  </router-link>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </Drawer>
</template>

<style lang="scss" scoped>
.hover-color.p-button:hover {
  background-color: var(--p-content-hover-background);
}
.wide-button.p-button {
  width: 100%;
  justify-content: flex-start;
}
</style>
