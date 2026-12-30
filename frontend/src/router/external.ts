import { createProps } from '@/router';
import { useAppStore, useContactStore } from '@/store';
import { INITIATIVE_PATH } from '@/utils/constants/application';
import { RouteName, StorageKey, Zone } from '@/utils/enums/application';
import { toTitleCase } from '@/utils/utils';

import type { RouteLocationNormalized, RouteLocationNormalizedLoaded, RouteRecordRaw } from 'vue-router';

function newContactRedirect(to: RouteLocationNormalized) {
  if (useContactStore().needsContactDetails) {
    globalThis.sessionStorage.setItem(StorageKey.CONTACT_REDIRECT, `${to.fullPath}`);
    return { name: RouteName.CONTACT };
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/e',
    beforeEnter: [newContactRedirect, () => useAppStore().setZone(Zone.EXTERNAL)],
    children: [
      {
        path: INITIATIVE_PATH,
        meta: {
          accessPrefix: 'ext',
          breadcrumb: (route: RouteLocationNormalizedLoaded) => toTitleCase(route.params.initiative as string),
          requiresAuth: true
        },
        children: [
          {
            path: '',
            name: RouteName.EXT_INITIATIVE,
            component: () => import('@/views/external/InitiativeView.vue')
          },
          {
            path: 'enquiry',
            // Electrification has no standalone enquiries
            beforeEnter: (to) => (to.params.initiative === 'electrification' ? { name: RouteName.NOT_FOUND } : true),
            meta: { breadcrumb: 'Enquiry Form' },
            children: [
              {
                path: '',
                name: RouteName.EXT_ENQUIRY_INTAKE,
                component: () => import('@/views/external/EnquiryIntakeView.vue'),
                props: createProps
              },
              {
                path: ':enquiryId',
                name: RouteName.EXT_ENQUIRY,
                component: () => import('@/views/external/EnquiryIntakeView.vue'),
                props: createProps
              },
              {
                path: ':enquiryId/confirmation',
                name: RouteName.EXT_ENQUIRY_CONFIRMATION,
                component: () => import('@/views/external/EnquiryConfirmationView.vue'),
                props: createProps,
                meta: { hideBreadcrumb: true }
              }
            ]
          },
          {
            path: 'intake',
            meta: { breadcrumb: 'Project Intake Form' },
            children: [
              {
                path: ':draftId?',
                name: RouteName.EXT_INTAKE,
                component: () => import('@/views/external/ProjectIntakeView.vue'),
                props: createProps
              },
              {
                path: ':projectId/confirmation',
                name: RouteName.EXT_INTAKE_CONFIRMATION,
                component: () => import('@/views/external/ProjectConfirmationView.vue'),
                props: createProps,
                meta: { hideBreadcrumb: true }
              }
            ]
          },
          {
            path: 'project/:projectId',
            meta: { dynamicBreadcrumb: 'project' },
            children: [
              {
                path: '',
                name: RouteName.EXT_PROJECT,
                component: () => import('@/views/external/ProjectView.vue'),
                props: createProps
              },
              {
                path: 'enquiry',
                meta: { breadcrumb: 'Enquiry Form' },
                children: [
                  {
                    path: '',
                    name: RouteName.EXT_PROJECT_ENQUIRY,
                    component: () => import('@/views/external/EnquiryIntakeView.vue'),
                    props: createProps
                  },
                  {
                    path: ':enquiryId',
                    name: RouteName.EXT_PROJECT_RELATED_ENQUIRY,
                    component: () => import('@/views/external/EnquiryIntakeView.vue'),
                    props: createProps
                  },
                  {
                    path: ':enquiryId/confirmation',
                    name: RouteName.EXT_PROJECT_ENQUIRY_CONFIRMATION,
                    component: () => import('@/views/external/EnquiryConfirmationView.vue'),
                    props: createProps,
                    meta: { hideBreadcrumb: true }
                  }
                ]
              },
              {
                path: 'intake',
                name: RouteName.EXT_PROJECT_INTAKE,
                component: () => import('@/views/external/ProjectIntakeView.vue'),
                props: createProps,
                meta: { breadcrumb: 'Project Intake Form' }
              },
              {
                path: 'permit/add',
                name: RouteName.EXT_PROJECT_PERMIT_ADD,
                component: () => import('@/views/external/PermitAddView.vue'),
                props: createProps,
                meta: { breadcrumb: 'Add permit(s)' }
              },
              {
                path: 'permit/:permitId',
                meta: { dynamicBreadcrumb: 'authorization' },
                children: [
                  {
                    path: '',
                    name: RouteName.EXT_PROJECT_PERMIT,
                    component: () => import('@/views/external/PermitStatusView.vue'),
                    props: createProps
                  },
                  {
                    path: 'enquiry',
                    meta: { breadcrumb: 'Enquiry Form' },
                    children: [
                      {
                        path: '',
                        name: RouteName.EXT_PROJECT_PERMIT_ENQUIRY,
                        component: () => import('@/views/external/EnquiryIntakeView.vue'),
                        props: createProps
                      },
                      {
                        path: ':enquiryId/confirmation',
                        name: RouteName.EXT_PROJECT_PERMIT_ENQUIRY_CONFIRMATION,
                        component: () => import('@/views/external/EnquiryConfirmationView.vue'),
                        props: createProps,
                        meta: { hideBreadcrumb: true }
                      }
                    ]
                  }
                ]
              }
            ]
          },
          {
            path: 'guide',
            name: RouteName.EXT_GUIDE,
            component: () => import('@/views/ComingSoonView.vue')
          }
        ]
      }
    ]
  }
];

export default routes;
