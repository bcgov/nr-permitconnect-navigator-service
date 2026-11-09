import { RouteName } from '@/utils/enums/application';
import { NavigationPermission } from '@/store/authzStore';

import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    path: '/contact',
    meta: { hideBreadcrumb: true },
    children: [
      {
        path: '',
        name: RouteName.CONTACT,
        component: () => import('@/views/contact/ContactView.vue'),
        meta: { requiresAuth: true, access: [NavigationPermission.GLO_USER] }
      }
    ]
  }
];

export default routes;
