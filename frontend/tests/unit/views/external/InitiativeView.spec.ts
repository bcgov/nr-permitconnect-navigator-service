import { createTestingPinia } from '@pinia/testing';
import PrimeVue from 'primevue/config';
import Tooltip from 'primevue/tooltip';
import { flushPromises, RouterLinkStub, shallowMount } from '@vue/test-utils';

import { default as i18n } from '@/i18n';
import {
  electrificationProjectService,
  enquiryService,
  generalProjectService,
  housingProjectService,
  permitService
} from '@/services';
import { Initiative, RouteName } from '@/utils/enums/application';
import InitiativeView from '@/views/external/InitiativeView.vue';
import { PRIMEVUE_STUBS, t } from '../../../helpers';
import ViewHeader from '@/components/common/ViewHeader.vue';
import EnquiryListProponent from '@/components/enquiry/EnquiryListProponent.vue';

import type { Enquiry } from '@/types';

// Mock functions we need to test
const pushMock = vi.fn();
const toastErrorMock = vi.fn();

// Mock dependencies
vi.mock('primevue/usetoast', () => ({
  useToast: () => ({
    add: vi.fn(),
    remove: vi.fn(),
    removeAll: vi.fn()
  })
}));

vi.mock('@/lib/primevue/useToast', () => ({
  useToast: () => ({
    error: toastErrorMock
  })
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({
    query: {},
    params: {}
    //name: 'housing-route'
  }),
  useRouter: () => ({
    push: pushMock
  })
}));

vi.mock('@/services/enquiryService', () => ({
  enquiryService: {
    listEnquiries: vi.fn()
  }
}));

vi.mock('@/services/electrificationProjectService', () => ({
  electrificationProjectService: {
    listDrafts: vi.fn(),
    listProjects: vi.fn()
  }
}));

vi.mock('@/services/generalProjectService', () => ({
  generalProjectService: {
    listDrafts: vi.fn(),
    listProjects: vi.fn()
  }
}));

vi.mock('@/services/housingProjectService', () => ({
  housingProjectService: {
    listDrafts: vi.fn(),
    listProjects: vi.fn()
  }
}));

vi.mock('@/services/permitService', () => ({
  permitService: {
    listPermits: vi.fn()
  }
}));

// Default component mounting wrapper settings
const wrapperSettings = (initiative: Initiative = Initiative.HOUSING) => ({
  global: {
    plugins: [
      createTestingPinia({
        initialState: {
          app: {
            initiative
          }
        }
      }),
      i18n,
      PrimeVue
    ],
    stubs: { 'font-awesome-icon': true, 'router-link': RouterLinkStub, ...PRIMEVUE_STUBS },
    directives: {
      Tooltip: Tooltip
    }
  }
});

// Tests
beforeEach(() => {
  vi.mocked(enquiryService.listEnquiries).mockResolvedValue([]);
  vi.mocked(electrificationProjectService.listDrafts).mockResolvedValue([]);
  vi.mocked(electrificationProjectService.listProjects).mockResolvedValue([]);
  vi.mocked(generalProjectService.listDrafts).mockResolvedValue([]);
  vi.mocked(generalProjectService.listProjects).mockResolvedValue([]);
  vi.mocked(housingProjectService.listDrafts).mockResolvedValue([]);
  vi.mocked(housingProjectService.listProjects).mockResolvedValue([]);
  vi.mocked(permitService.listPermits).mockResolvedValue([]);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('InitiativeView.vue', () => {
  it('throws error if unknown initiative', async () => {
    shallowMount(InitiativeView, wrapperSettings(Initiative.PCNS));
    await flushPromises();

    expect(toastErrorMock).toHaveBeenCalledWith(t('views.initiativeStateError'), undefined, undefined);
  });

  it('catches API errors and calls toast', async () => {
    vi.mocked(enquiryService.listEnquiries).mockRejectedValueOnce(new Error('BOOM'));

    shallowMount(InitiativeView, wrapperSettings());
    await flushPromises();

    expect(toastErrorMock).toHaveBeenCalledWith('BOOM', undefined, undefined);
  });

  it('renders the ViewHeader component', async () => {
    const wrapper = shallowMount(InitiativeView, wrapperSettings());
    await flushPromises();
    expect(wrapper.findComponent(ViewHeader).exists()).toBe(true);
  });

  describe.each([Initiative.HOUSING, Initiative.ELECTRIFICATION, Initiative.GENERAL])(
    'general enquiries in %s',
    (initiative) => {
      it('links to the section from the top of the page', async () => {
        const wrapper = shallowMount(InitiativeView, wrapperSettings(initiative));
        await flushPromises();

        const link = wrapper
          .findAllComponents(RouterLinkStub)
          .find((x) => x.text() === t('views.e.initiativeView.generalEnquiries'));
        expect(link?.props('to')).toEqual({ name: RouteName.EXT_INITIATIVE, hash: '#enquiries' });
        expect(wrapper.find('h2#enquiries').text()).toBe(t('views.e.initiativeView.generalEnquiries'));
      });

      it('lists only the enquiries that are not related to a project', async () => {
        const generalEnquiry = { enquiryId: 'enquiry-1', relatedActivityId: null } as Enquiry;
        const projectEnquiry = { enquiryId: 'enquiry-2', relatedActivityId: 'activity-1' } as Enquiry;
        vi.mocked(enquiryService.listEnquiries).mockResolvedValue([generalEnquiry, projectEnquiry]);

        const wrapper = shallowMount(InitiativeView, wrapperSettings(initiative));
        await flushPromises();

        const list = wrapper.findComponent(EnquiryListProponent);
        expect(list.props('enquiries')).toEqual([generalEnquiry]);
        expect(list.props('loading')).toBe(false);
      });

      it('opens the enquiry form from the submit button', async () => {
        const wrapper = shallowMount(InitiativeView, wrapperSettings(initiative));
        await flushPromises();

        await wrapper
          .findAll('button')
          .find((x) => x.text() === t('views.e.initiativeView.submitNewEnquiry'))
          ?.trigger('click');

        expect(pushMock).toHaveBeenCalledTimes(1);
        expect(pushMock).toHaveBeenCalledWith({ name: RouteName.EXT_ENQUIRY_INTAKE });
      });
    }
  );
});
