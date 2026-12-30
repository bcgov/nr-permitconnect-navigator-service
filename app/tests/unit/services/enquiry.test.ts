import { mockReset } from 'vitest-mock-extended';

import {
  TEST_CONTACT_1,
  TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
  TEST_CURRENT_CONTEXT,
  TEST_ENQUIRY_1,
  TEST_ENQUIRY_INTAKE
} from '#tests/unit/data/index';
import { mockRepos } from '#tests/__mocks__/unitOfWorkMock';
import { activityContactScope } from '#src/db/utils/utils';
import * as enquiryDomain from '#src/domains/enquiry';
import {
  createEnquiryService,
  getEnquiryService,
  listEnquiriesService,
  listRelatedEnquiriesService,
  patchEnquiryService,
  searchEnquiriesService
} from '#src/services/enquiry';
import { Initiative } from '#src/utils/enums/application';
import { ActivityContactRole, EnquirySubmittedMethod } from '#src/utils/enums/projectCommon';

import type { SearchEnquiriesRequest } from '#types';

vi.mock('config');

const generateEnquiryDataSpy = vi.spyOn(enquiryDomain, 'generateEnquiryData');
const emailEnquiryConfirmationSpy = vi.spyOn(enquiryDomain, 'emailEnquiryConfirmation');
const SCOPE_SELF = { ...TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR, attributes: ['scope:self'] };

const ENQUIRY_INCLUDE = {
  activity: {
    include: {
      activityContact: {
        include: {
          contact: true
        }
      }
    }
  }
};

describe('enquiry service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReset(mockRepos);
  });

  describe('createEnquiryService', () => {
    it('generates data, creates the enquiry, upserts the contact and links related contacts', async () => {
      const relatedContact = { activityId: TEST_ENQUIRY_INTAKE.relatedActivityId, contactId: 'other-contact-id' };

      generateEnquiryDataSpy.mockResolvedValue(TEST_ENQUIRY_1 as never);
      mockRepos.enquiry.create.mockResolvedValue(TEST_ENQUIRY_1 as never);
      mockRepos.contact.upsert.mockResolvedValue(TEST_CONTACT_1 as never);
      mockRepos.contact.search.mockResolvedValue([TEST_CONTACT_1] as never);
      mockRepos.activityContact.findMany.mockResolvedValue([relatedContact] as never);
      mockRepos.activityContact.create.mockResolvedValue(undefined as never);
      emailEnquiryConfirmationSpy.mockResolvedValue(undefined);

      const result = await createEnquiryService(TEST_CURRENT_CONTEXT, TEST_ENQUIRY_INTAKE);

      expect(generateEnquiryDataSpy).toHaveBeenCalledTimes(1);
      expect(generateEnquiryDataSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          activity: mockRepos.activity,
          activityContact: mockRepos.activityContact,
          contact: mockRepos.contact,
          initiative: mockRepos.initiative
        }),
        TEST_ENQUIRY_INTAKE,
        TEST_CURRENT_CONTEXT
      );

      expect(mockRepos.enquiry.create).toHaveBeenCalledTimes(1);
      expect(mockRepos.enquiry.create).toHaveBeenCalledWith({
        ...TEST_ENQUIRY_1,
        assignedUserId: null,
        addedToAts: false,
        atsClientId: null,
        atsEnquiryId: null,
        submittedMethod: EnquirySubmittedMethod.PCNS
      });

      expect(mockRepos.contact.upsert).toHaveBeenCalledTimes(1);
      expect(mockRepos.contact.upsert).toHaveBeenCalledWith(
        { contactId: TEST_ENQUIRY_INTAKE.contact.contactId },
        TEST_ENQUIRY_INTAKE.contact,
        TEST_ENQUIRY_INTAKE.contact
      );

      expect(mockRepos.contact.search).toHaveBeenCalledWith({ userId: [TEST_CURRENT_CONTEXT.userId] });
      expect(mockRepos.activityContact.findMany).toHaveBeenCalledWith({
        where: {
          activityId: TEST_ENQUIRY_INTAKE.relatedActivityId,
          NOT: {
            contactId: TEST_CONTACT_1.contactId
          }
        }
      });
      expect(mockRepos.activityContact.create).toHaveBeenCalledTimes(1);
      expect(mockRepos.activityContact.create).toHaveBeenCalledWith({
        activityId: TEST_ENQUIRY_1.activityId,
        contactId: relatedContact.contactId,
        role: ActivityContactRole.MEMBER
      });

      expect(emailEnquiryConfirmationSpy).toHaveBeenCalledTimes(1);
      expect(emailEnquiryConfirmationSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          electrificationProject: mockRepos.electrificationProject,
          generalProject: mockRepos.generalProject,
          housingProject: mockRepos.housingProject
        }),
        { ...TEST_ENQUIRY_1, contact: TEST_CONTACT_1 },
        TEST_CURRENT_CONTEXT.initiative,
        TEST_ENQUIRY_INTAKE.relatedActivityId
      );

      expect(result).toEqual({ ...TEST_ENQUIRY_1, contact: TEST_CONTACT_1 });
    });

    it('skips related contact linking when there is no relatedActivityId', async () => {
      const intakeNoRelated = { ...TEST_ENQUIRY_INTAKE, relatedActivityId: undefined };

      generateEnquiryDataSpy.mockResolvedValue(TEST_ENQUIRY_1 as never);
      mockRepos.enquiry.create.mockResolvedValue(TEST_ENQUIRY_1 as never);
      mockRepos.contact.upsert.mockResolvedValue(TEST_CONTACT_1 as never);
      emailEnquiryConfirmationSpy.mockResolvedValue(undefined);

      const result = await createEnquiryService(TEST_CURRENT_CONTEXT, intakeNoRelated);

      expect(mockRepos.enquiry.create).toHaveBeenCalledTimes(1);
      expect(mockRepos.contact.search).not.toHaveBeenCalled();
      expect(mockRepos.activityContact.findMany).not.toHaveBeenCalled();
      expect(mockRepos.activityContact.create).not.toHaveBeenCalled();
      expect(emailEnquiryConfirmationSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          electrificationProject: mockRepos.electrificationProject,
          generalProject: mockRepos.generalProject,
          housingProject: mockRepos.housingProject
        }),
        { ...TEST_ENQUIRY_1, contact: TEST_CONTACT_1 },
        TEST_CURRENT_CONTEXT.initiative,
        undefined
      );
      expect(result).toEqual({ ...TEST_ENQUIRY_1, contact: TEST_CONTACT_1 });
    });
  });

  describe('getEnquiryService', () => {
    it('fetches a single enquiry by id with the activity/contact include', async () => {
      mockRepos.enquiry.findFirstOrThrow.mockResolvedValue(TEST_ENQUIRY_1 as never);

      const result = await getEnquiryService(TEST_ENQUIRY_1.enquiryId);

      expect(mockRepos.enquiry.findFirstOrThrow).toHaveBeenCalledTimes(1);
      expect(mockRepos.enquiry.findFirstOrThrow).toHaveBeenCalledWith({
        where: { enquiryId: TEST_ENQUIRY_1.enquiryId },
        include: ENQUIRY_INCLUDE
      });
      expect(result).toEqual(TEST_ENQUIRY_1);
    });
  });

  describe('listEnquiriesService', () => {
    it('lists all enquiries in the current initiative when not scope:self', async () => {
      const enquiries = [TEST_ENQUIRY_1];
      mockRepos.enquiry.findMany.mockResolvedValue(enquiries as never);

      const result = await listEnquiriesService(TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR, TEST_CURRENT_CONTEXT);

      expect(mockRepos.enquiry.findMany).toHaveBeenCalledTimes(1);
      expect(mockRepos.enquiry.findMany).toHaveBeenCalledWith({
        where: { AND: [{ activity: { initiative: { code: Initiative.HOUSING } } }, {}] },
        include: { ...ENQUIRY_INCLUDE, user: true }
      });
      expect(result).toEqual(enquiries);
    });

    it.each([Initiative.ELECTRIFICATION, Initiative.GENERAL, Initiative.HOUSING])(
      'scopes the query to the current user and the %s initiative when scope:self',
      async (initiative) => {
        mockRepos.enquiry.findMany.mockResolvedValue([] as never);

        await listEnquiriesService(SCOPE_SELF, { ...TEST_CURRENT_CONTEXT, initiative });

        expect(mockRepos.enquiry.findMany).toHaveBeenCalledTimes(1);
        expect(mockRepos.enquiry.findMany).toHaveBeenCalledWith({
          where: {
            AND: [{ activity: { initiative: { code: initiative } } }, activityContactScope(TEST_CURRENT_CONTEXT.userId)]
          },
          include: { ...ENQUIRY_INCLUDE, user: true }
        });
      }
    );
  });

  describe('listRelatedEnquiriesService', () => {
    it('lists related enquiries for an activity, unscoped when not scope:self', async () => {
      const enquiries = [TEST_ENQUIRY_1];
      mockRepos.enquiry.findMany.mockResolvedValue(enquiries as never);

      const result = await listRelatedEnquiriesService(
        TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
        TEST_CURRENT_CONTEXT,
        'ACTI1234'
      );

      expect(mockRepos.enquiry.findMany).toHaveBeenCalledTimes(1);
      expect(mockRepos.enquiry.findMany).toHaveBeenCalledWith({
        where: { relatedActivityId: 'ACTI1234' },
        include: ENQUIRY_INCLUDE,
        orderBy: { createdAt: 'asc' }
      });
      expect(result).toEqual(enquiries);
    });

    it('scopes the query to the current user when scope:self', async () => {
      mockRepos.enquiry.findMany.mockResolvedValue([] as never);

      await listRelatedEnquiriesService(SCOPE_SELF, TEST_CURRENT_CONTEXT, 'ACTI1234');

      expect(mockRepos.enquiry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { relatedActivityId: 'ACTI1234', ...activityContactScope(TEST_CURRENT_CONTEXT.userId) }
        })
      );
    });
  });

  describe('searchEnquiriesService', () => {
    const params: SearchEnquiriesRequest = { enquiryId: [TEST_ENQUIRY_1.enquiryId], includeUser: true };

    it('searches enquiries via the repository, unscoped when not scope:self', async () => {
      const enquiries = [TEST_ENQUIRY_1];
      mockRepos.enquiry.search.mockResolvedValue(enquiries as never);

      const result = await searchEnquiriesService(
        TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
        TEST_CURRENT_CONTEXT,
        params,
        Initiative.ELECTRIFICATION
      );

      expect(mockRepos.enquiry.search).toHaveBeenCalledTimes(1);
      expect(mockRepos.enquiry.search).toHaveBeenCalledWith(params, Initiative.ELECTRIFICATION, undefined);
      expect(result).toEqual(enquiries);
    });

    it('scopes the search to the current user when scope:self', async () => {
      mockRepos.enquiry.search.mockResolvedValue([] as never);

      await searchEnquiriesService(SCOPE_SELF, TEST_CURRENT_CONTEXT, params, Initiative.ELECTRIFICATION);

      expect(mockRepos.enquiry.search).toHaveBeenCalledWith(
        params,
        Initiative.ELECTRIFICATION,
        TEST_CURRENT_CONTEXT.userId
      );
    });
  });

  describe('patchEnquiryService', () => {
    it('updates the enquiry then returns the refreshed record', async () => {
      const data = { enquiryDescription: 'Updated description' };
      mockRepos.enquiry.patch.mockResolvedValue(TEST_ENQUIRY_1 as never);
      mockRepos.enquiry.findFirstOrThrow.mockResolvedValue(TEST_ENQUIRY_1 as never);

      const result = await patchEnquiryService(TEST_ENQUIRY_1.enquiryId, data);

      expect(mockRepos.enquiry.patch).toHaveBeenCalledTimes(1);
      expect(mockRepos.enquiry.patch).toHaveBeenCalledWith(
        { enquiryId: TEST_ENQUIRY_1.enquiryId },
        { enquiryDescription: 'Updated description' }
      );
      expect(mockRepos.enquiry.findFirstOrThrow).toHaveBeenCalledTimes(1);
      expect(mockRepos.enquiry.findFirstOrThrow).toHaveBeenCalledWith({
        where: { enquiryId: TEST_ENQUIRY_1.enquiryId },
        include: ENQUIRY_INCLUDE
      });
      expect(result).toEqual(TEST_ENQUIRY_1);
    });
  });
});
