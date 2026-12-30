import { createRouter, createWebHistory } from 'vue-router';

import externalRoutes from '@/router/external';
import internalRoutes from '@/router/internal';
import oidcRoutes from '@/router/oidc';
import contactRoutes from '@/router/contact';
import { AuthService } from '@/services';
import {
  useAppStore,
  useAuthNStore,
  useAuthZStore,
  useCodeStore,
  useConfigStore,
  useEnquiryStore,
  usePermitStore,
  useProjectStore
} from '@/store';
import { NavigationPermission } from '@/store/authzStore';
import { Initiative, RouteName, StorageKey, Zone } from '@/utils/enums/application';
import { loadAuthenticatedContext } from '@/utils/bootstrap';
import { omit } from '@/utils/utils';

import type { LocationQuery, RouteLocationNormalizedGeneric, RouteParamsGeneric, RouteRecordRaw } from 'vue-router';

/**
 * Checks for user access to the requested route and redirect if necessary
 * @param to The route to navigate to
 * @returns A Vue route
 */
function accessHandler(to: RouteLocationNormalizedGeneric) {
  const { access, accessPrefix } = to.meta;
  // Initiative routes are shared, so their default permission comes from the zone and initiative
  const required = (access ?? (accessPrefix ? [`${accessPrefix}_${to.params.initiative}`] : undefined)) as
    NavigationPermission[] | undefined;

  if (required?.length && !useAuthZStore().canNavigate(required)) {
    return { name: RouteName.NOT_FOUND };
  }
}

/**
 * Obtains any information that should be loaded only once on hard navigation
 */
async function bootstrap() {
  const appStore = useAppStore();
  const authnStore = useAuthNStore();
  const codeStore = useCodeStore();
  const configStore = useConfigStore();

  appStore.beginDeterminateLoading();

  await configStore.init();
  await authnStore.init();
  await codeStore.init();

  await loadAuthenticatedContext();

  appStore.endDeterminateLoading();
}

/**
 * Parses the route query and params to generate Vue props
 * @param route The route object
 * @returns A Vue props object
 */
export function createProps(route: { query: LocationQuery; params: RouteParamsGeneric }): object {
  return { ...route.query, ...omit(route.params, ['initiative']) };
}

/**
 * Sends users to the other zone's initiative landing page when they can't access this one
 * @param to The route to navigate to
 * @returns A Vue route
 */
function entryRedirect(to: RouteLocationNormalizedGeneric) {
  // Without access to either zone, bouncing between them would redirect forever
  const otherZone = (name: RouteName, zone: 'ext' | 'int') =>
    useAuthZStore().canNavigate(`${zone}_${to.params.initiative}` as NavigationPermission)
      ? { name, params: to.params }
      : { name: RouteName.NOT_FOUND };

  if (to.name === RouteName.INT_INITIATIVE && accessHandler(to)) {
    return otherZone(RouteName.EXT_INITIATIVE, 'ext');
  }
  if (to.name === RouteName.EXT_INITIATIVE && accessHandler(to)) {
    return otherZone(RouteName.INT_INITIATIVE, 'int');
  }
}

function convertRemToPixels(rem: number) {
  const pixels = rem * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return pixels || 64;
}

// Content loads after navigation, so wait until the scroll target can actually be reached
function waitFor(ready: () => boolean, timeout = 2000): Promise<void> {
  const start = performance.now();
  return new Promise((resolve) => {
    const check = () => (ready() || performance.now() - start > timeout ? resolve() : requestAnimationFrame(check));
    check();
  });
}

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    beforeEnter: [
      bootstrap,
      () => {
        useAppStore().setInitiative(Initiative.PCNS);
        useAppStore().setZone(Zone.GLOBAL);
      }
    ],
    children: [
      {
        path: '/',
        name: RouteName.HOME,
        component: () => import('@/views/HomeView.vue'),
        beforeEnter: [
          () => {
            useAppStore().setInitiative(Initiative.PCNS);
            useAppStore().setZone(Zone.GLOBAL);
          }
        ],
        meta: { hideBreadcrumb: true }
      },
      {
        path: '/developer',
        name: RouteName.DEVELOPER,
        component: () => import('@/views/DeveloperView.vue'),
        meta: { requiresAuth: true, access: [NavigationPermission.DEVELOPER] }
      },
      {
        path: '/forbidden',
        name: RouteName.FORBIDDEN,
        component: () => import('@/views/ForbiddenView.vue')
      },

      ...externalRoutes,
      ...internalRoutes,
      ...oidcRoutes,
      ...contactRoutes,

      {
        path: '/:pathMatch(.*)*',
        name: RouteName.NOT_FOUND,
        component: () => import('@/views/NotFoundView.vue'),
        meta: { hideBreadcrumb: true }
      }
    ]
  }
];

export default function getRouter() {
  const appStore = useAppStore();
  const authService = new AuthService();

  const router = createRouter({
    history: createWebHistory(),
    routes,
    // Views with tabs should keep the active tab in the query, or a restored position lands on the wrong layout
    scrollBehavior(to, from, savedPosition) {
      if (savedPosition) {
        const { top } = savedPosition;
        return waitFor(() => document.documentElement.scrollHeight - window.innerHeight >= top).then(
          () => savedPosition
        );
      }
      if (to.hash) {
        return waitFor(() => !!document.getElementById(to.hash.slice(1))).then(() => ({
          el: to.hash,
          behavior: 'smooth' as const,
          top: convertRemToPixels(5)
        }));
      }
      // Staying on the same route keeps the scroll position, e.g. a draft autosave adding its draftId param
      if (to.name === from.name && to.params.initiative === from.params.initiative) return false;
      return { top: 0 };
    }
  });

  // Redirects re-run beforeEach and duplicates run only afterEach, so track the navigation instead of pairing hooks
  let navigating = false;

  router.beforeEach(async (to, from) => {
    if (!navigating) {
      navigating = true;
      appStore.beginDeterminateLoading();
    }

    // Authentication guard
    if (to.meta.requiresAuth) {
      const user = await authService.getUser();
      if (!user || user.expired) {
        globalThis.sessionStorage.setItem(StorageKey.AUTH, `${to.fullPath}`);
        router.push({ name: RouteName.OIDC_LOGIN });
        return;
      }
    }

    // Reset stores if navigating to a new route
    // We do not want to reset stores if navigating to the same named route
    // Typically this means param, query, or hash is being silently updated
    if (to.name !== from.name || to.params.initiative !== from.params.initiative) {
      useEnquiryStore().reset();
      usePermitStore().reset();
      useProjectStore().reset();
    }
  });

  // Runs after every beforeEnter, so bootstrap has loaded permissions
  // Guards live here because beforeEnter doesn't rerun when only the initiative param changes
  router.beforeResolve((to) => {
    if (to.params.initiative) appStore.setInitiative((to.params.initiative as string).toUpperCase() as Initiative);
    return entryRedirect(to) ?? accessHandler(to);
  });

  router.afterEach(() => {
    globalThis.sessionStorage.removeItem(StorageKey.CHUNK_RELOAD);
    if (!navigating) return;
    navigating = false;
    appStore.endDeterminateLoading();
  });

  // Errors skip afterEach, so loading has to end here too
  router.onError((error, to) => {
    if (navigating) {
      navigating = false;
      appStore.endDeterminateLoading();
    }

    // A deploy removes the old chunks an open tab still references, so reload once per path to fetch the new ones
    const isChunkError = /dynamically imported module|Importing a module script failed/i.test(error?.message);
    if (isChunkError && globalThis.sessionStorage.getItem(StorageKey.CHUNK_RELOAD) !== to.fullPath) {
      globalThis.sessionStorage.setItem(StorageKey.CHUNK_RELOAD, to.fullPath);
      globalThis.location.assign(to.fullPath);
    }
  });

  return router;
}
