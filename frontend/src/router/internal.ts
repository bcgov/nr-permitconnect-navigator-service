import { createProps } from '@/router';
import { useAppStore } from '@/store';
import { NavigationPermission } from '@/store/authzStore';
import { INITIATIVE_PATH } from '@/utils/constants/application';
import { RouteName, Zone } from '@/utils/enums/application';

import type { RouteRecordRaw } from 'vue-router';

const noteRoute = (name: RouteName): RouteRecordRaw => ({
  path: 'note',
  meta: { dynamicBreadcrumb: 'note' },
  children: [
    {
      path: ':noteHistoryId?',
      name,
      component: () => import('@/views/internal/NoteView.vue'),
      props: createProps
    }
  ]
});

const routes: RouteRecordRaw[] = [
  {
    path: '/i',
    beforeEnter: [() => useAppStore().setZone(Zone.INTERNAL)],
    children: [
      {
        path: INITIATIVE_PATH,
        meta: { accessPrefix: 'int', requiresAuth: true },
        children: [
          {
            path: '',
            meta: { breadcrumb: 'Submissions' },
            children: [
              {
                path: '',
                name: RouteName.INT_INITIATIVE,
                component: () => import('@/views/internal/InitiativeView.vue')
              },
              {
                path: 'enquiry/:enquiryId',
                meta: { dynamicBreadcrumb: 'enquiry' },
                children: [
                  {
                    path: '',
                    name: RouteName.INT_ENQUIRY,
                    component: () => import('@/views/internal/EnquiryView.vue'),
                    props: createProps
                  },
                  noteRoute(RouteName.INT_ENQUIRY_NOTE)
                ]
              },
              {
                path: 'project/:projectId',
                meta: { dynamicBreadcrumb: 'project' },
                children: [
                  {
                    path: '',
                    name: RouteName.INT_PROJECT,
                    component: () => import('@/views/internal/ProjectView.vue'),
                    props: createProps
                  },
                  {
                    path: 'enquiry/:enquiryId',
                    meta: { dynamicBreadcrumb: 'enquiry' },
                    children: [
                      {
                        path: '',
                        name: RouteName.INT_PROJECT_ENQUIRY,
                        component: () => import('@/views/internal/EnquiryView.vue'),
                        props: createProps
                      },
                      noteRoute(RouteName.INT_PROJECT_ENQUIRY_NOTE)
                    ]
                  },
                  {
                    path: 'authorization',
                    meta: { dynamicBreadcrumb: 'authorization' },
                    children: [
                      {
                        path: ':permitId?',
                        name: RouteName.INT_PROJECT_AUTHORIZATION,
                        component: () => import('@/views/internal/AuthorizationView.vue'),
                        props: createProps
                      }
                    ]
                  },
                  noteRoute(RouteName.INT_PROJECT_NOTE),
                  {
                    path: 'proponent',
                    meta: { breadcrumb: 'Proponent view' },
                    children: [
                      {
                        path: '',
                        name: RouteName.INT_PROJECT_PROPONENT,
                        // TODO: Consider creating reuse component from view so we can create a separate internal view
                        component: () => import('@/views/external/ProjectView.vue'),
                        props: createProps
                      },
                      {
                        path: ':permitId',
                        name: RouteName.INT_PROJECT_PROPONENT_PERMIT,
                        // TODO: Consider creating reuse component from view so we can create a separate internal view
                        component: () => import('@/views/external/PermitStatusView.vue'),
                        props: createProps,
                        meta: { dynamicBreadcrumb: 'authorization' }
                      }
                    ]
                  }
                ]
              }
            ]
          },
          {
            path: 'contact',
            meta: { breadcrumb: 'Contacts' },
            children: [
              {
                path: '',
                name: RouteName.INT_CONTACT,
                component: () => import('@/views/internal/ContactsView.vue')
              },
              {
                path: ':contactId',
                name: RouteName.INT_CONTACT_PAGE,
                component: () => import('@/views/internal/ContactPageView.vue'),
                props: createProps,
                meta: { breadcrumb: 'Contact Details' }
              }
            ]
          },
          {
            path: 'user',
            name: RouteName.INT_USER_MANAGEMENT,
            component: () => import('@/views/internal/UserManagementView.vue'),
            meta: { access: [NavigationPermission.INT_USER_MANAGEMENT], breadcrumb: 'User management' }
          }
        ]
      }
    ]
  }
];

export default routes;
