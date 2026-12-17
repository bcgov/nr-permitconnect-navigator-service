import { mockReset } from 'vitest-mock-extended';

import {
  TEST_CONTACT_1,
  TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
  TEST_CURRENT_CONTEXT,
  TEST_PERMIT_1,
  TEST_PERMIT_NOTE_1,
  TEST_PERMIT_TYPE_1
} from '#tests/unit/data/index';
import { prismaTxMock } from '#tests/__mocks__/prismaMock';
import { mockRepos } from '#tests/__mocks__/unitOfWorkMock';
import { PermitStage, PermitState } from '#src/db/codes/enums';
import { unitOfWork } from '#src/db/unitOfWork';
import { activityContactScope } from '#src/db/utils/utils';
import * as permitDomain from '#src/domains/permit';
import * as permitTrackingDomain from '#src/domains/permitTracking';
import * as chesExternal from '#src/external/ches';
import * as externalPeach from '#src/external/peach';
import * as peachParser from '#src/parsers/peach';
import * as permitService from '#src/services/permit';
import { Initiative } from '#src/utils/enums/application';
import { PeachIntegratedSystem, PermitNeeded } from '#src/utils/enums/permit';
import Problem from '#src/utils/problem';

import type { CurrentAuthorization, IntakePermitRequest } from '#types';

vi.mock('config');

const createPermitUpdateNoteSpy = vi
  .spyOn(permitDomain, 'createPermitUpdateNote')
  .mockResolvedValue(TEST_PERMIT_NOTE_1 as never);
const preparePermitUpdateEmailsSpy = vi.spyOn(permitDomain, 'preparePermitUpdateEmails');
const prepareIntakePermitEmails = vi.spyOn(permitDomain, 'prepareIntakePermitEmails');
const upsertPermitTrackingSpy = vi.spyOn(permitTrackingDomain, 'upsertPermitTracking');
const getPiesRecordSpy = vi.spyOn(externalPeach, 'getPiesRecord');
const summarizePiesRecordSpy = vi.spyOn(peachParser, 'summarizePiesRecord');
const emailSpy = vi.spyOn(chesExternal, 'email').mockResolvedValue({} as never);

describe('permit service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReset(mockRepos);
  });

  describe('deletePermitService', () => {
    it('deletes permit, permitNotes, and permitTrackings', async () => {
      mockRepos.permit.delete.mockResolvedValue({} as never);
      mockRepos.permitNote.deleteMany.mockResolvedValue({} as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValue({} as never);

      await permitService.deletePermitService(TEST_PERMIT_1.permitId);

      expect(mockRepos.permit.delete).toHaveBeenCalledWith({ permitId: TEST_PERMIT_1.permitId });
      expect(mockRepos.permitNote.deleteMany).toHaveBeenCalledWith({ permitId: TEST_PERMIT_1.permitId });
      expect(mockRepos.permitTracking.deleteMany).toHaveBeenCalledWith({ permitId: TEST_PERMIT_1.permitId });
    });
  });

  describe('getPermitService', () => {
    it('fetches permit with includes', async () => {
      mockRepos.permit.findFirstOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);

      const response = await permitService.getPermitService(TEST_PERMIT_1.permitId);

      expect(mockRepos.permit.findFirstOrThrow).toHaveBeenCalledWith({
        where: { permitId: TEST_PERMIT_1.permitId },
        include: {
          permitType: true,
          permitNote: { orderBy: { createdAt: 'desc' } },
          permitTracking: { include: { sourceSystemKind: true } }
        }
      });
      expect(response).toStrictEqual(TEST_PERMIT_1);
    });
  });

  describe('intakePermitService', () => {
    beforeEach(() => {
      mockRepos.contact.findFirst.mockResolvedValue(TEST_CONTACT_1 as never);
    });

    it('creates a permit for each applied permit and tracking only for those with a trackingId', async () => {
      const intakeData: IntakePermitRequest[] = [
        {
          activityId: TEST_PERMIT_1.activityId,
          permitTypeId: TEST_PERMIT_1.permitTypeId,
          trackingId: 'REC-1',
          submittedDate: new Date('2024-01-01')
        },
        {
          activityId: TEST_PERMIT_1.activityId,
          permitTypeId: TEST_PERMIT_1.permitTypeId
        }
      ];

      mockRepos.permit.upsert.mockResolvedValue({} as never);
      upsertPermitTrackingSpy.mockResolvedValueOnce({} as never);
      prepareIntakePermitEmails.mockResolvedValueOnce([]);
      mockRepos.permit.findMany.mockResolvedValueOnce([TEST_PERMIT_1] as never);

      const response = await permitService.intakePermitService(
        TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
        TEST_CURRENT_CONTEXT,
        intakeData
      );

      expect(mockRepos.permit.upsert).toHaveBeenCalledTimes(2);
      expect(mockRepos.permit.upsert).toHaveBeenCalledWith(
        { permitId: expect.any(String) },
        expect.objectContaining({
          activityId: intakeData[0].activityId,
          permitTypeId: intakeData[0].permitTypeId,
          stage: PermitStage.APPLICATION_SUBMISSION,
          needed: PermitNeeded.YES,
          state: PermitState.IN_PROGRESS,
          submittedDate: intakeData[0].submittedDate
        }),
        expect.objectContaining({ activityId: intakeData[0].activityId })
      );

      expect(upsertPermitTrackingSpy).toHaveBeenCalledTimes(1);
      expect(upsertPermitTrackingSpy).toHaveBeenCalledWith(
        { permitTracking: mockRepos.permitTracking },
        expect.objectContaining({ trackingId: 'REC-1', permitId: expect.any(String) })
      );

      expect(mockRepos.permit.findMany).toHaveBeenCalledWith({
        where: { permitId: { in: [expect.any(String), expect.any(String)] } }
      });
      expect(response).toStrictEqual([TEST_PERMIT_1]);
    });

    it('does not create a tracking record when no trackingId is provided', async () => {
      const intakeData: IntakePermitRequest[] = [
        { activityId: TEST_PERMIT_1.activityId, permitTypeId: TEST_PERMIT_1.permitTypeId }
      ];

      mockRepos.permit.upsert.mockResolvedValueOnce({} as never);
      mockRepos.permit.findMany.mockResolvedValueOnce([] as never);
      prepareIntakePermitEmails.mockResolvedValueOnce([]);

      await permitService.intakePermitService(TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR, TEST_CURRENT_CONTEXT, intakeData);

      expect(upsertPermitTrackingSpy).not.toHaveBeenCalled();
    });

    it('returns an empty array when given no permits to intake', async () => {
      mockRepos.permit.findMany.mockResolvedValueOnce([] as never);

      const response = await permitService.intakePermitService(
        TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
        TEST_CURRENT_CONTEXT,
        []
      );

      expect(mockRepos.permit.upsert).not.toHaveBeenCalled();
      expect(upsertPermitTrackingSpy).not.toHaveBeenCalled();
      expect(mockRepos.permit.findMany).toHaveBeenCalledWith({ where: { permitId: { in: [] } } });
      expect(response).toStrictEqual([]);
    });

    describe('scope:self delegate check', () => {
      const proponentAuthContext: CurrentAuthorization = {
        ...TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
        attributes: ['scope:self']
      };
      const intakeData: IntakePermitRequest[] = [
        { activityId: TEST_PERMIT_1.activityId, permitTypeId: TEST_PERMIT_1.permitTypeId }
      ];

      it('throws 403 when the scope:self user is not a delegate for one of the activities', async () => {
        mockRepos.activityContact.findMany.mockResolvedValueOnce([] as never);

        await expect(
          permitService.intakePermitService(proponentAuthContext, TEST_CURRENT_CONTEXT, intakeData)
        ).rejects.toThrow(
          new Problem(403, { detail: 'User is not a delegate for one or more activities in the permit request list' })
        );
        expect(mockRepos.permit.upsert).not.toHaveBeenCalled();
      });

      it('proceeds when the scope:self user is a delegate for every activity', async () => {
        mockRepos.activityContact.findMany.mockResolvedValueOnce([{ activityId: TEST_PERMIT_1.activityId }] as never);
        mockRepos.permit.upsert.mockResolvedValueOnce({} as never);
        mockRepos.permit.findMany.mockResolvedValueOnce([TEST_PERMIT_1] as never);
        prepareIntakePermitEmails.mockResolvedValueOnce([]);

        await permitService.intakePermitService(proponentAuthContext, TEST_CURRENT_CONTEXT, intakeData);

        expect(mockRepos.activityContact.findMany).toHaveBeenCalledWith({
          where: { contact: { user: { userId: TEST_CURRENT_CONTEXT.userId } } },
          select: { activityId: true }
        });
        expect(mockRepos.permit.upsert).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('listPermitsService', () => {
    it('fetches permits, unscoped when not scope:self', async () => {
      const mockPermits = [TEST_PERMIT_1];
      mockRepos.permit.findMany.mockResolvedValueOnce(mockPermits as never);

      const response = await permitService.listPermitsService(
        TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
        TEST_CURRENT_CONTEXT,
        { activityId: TEST_PERMIT_1.activityId }
      );

      expect(mockRepos.permit.findMany).toHaveBeenCalledWith({
        where: { activityId: TEST_PERMIT_1.activityId },
        orderBy: { permitType: { name: 'asc' } },
        include: {
          activity: { include: { activityContact: true } },
          permitType: true,
          permitNote: false,
          permitTracking: { include: { sourceSystemKind: true } }
        }
      });
      expect(response).toStrictEqual(mockPermits);
    });

    it('scopes the query to the current user when scope:self', async () => {
      mockRepos.permit.findMany.mockResolvedValueOnce([] as never);

      await permitService.listPermitsService(
        { ...TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR, attributes: ['scope:self'] },
        TEST_CURRENT_CONTEXT,
        { activityId: TEST_PERMIT_1.activityId }
      );

      expect(mockRepos.permit.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { activityId: TEST_PERMIT_1.activityId, ...activityContactScope(TEST_CURRENT_CONTEXT.userId) }
        })
      );
    });

    it('fetches permits with notes included when includeNotes is true', async () => {
      mockRepos.permit.findMany.mockResolvedValueOnce([TEST_PERMIT_1] as never);

      await permitService.listPermitsService(TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR, TEST_CURRENT_CONTEXT, {
        activityId: TEST_PERMIT_1.activityId,
        includeNotes: true
      });

      expect(mockRepos.permit.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            permitNote: { orderBy: { createdAt: 'desc' } }
          })
        })
      );
    });
  });

  describe('searchPermitsService', () => {
    const mockSearchResult = { permits: [TEST_PERMIT_1], totalRecords: 1 };

    it('searches unscoped when not scope:self', async () => {
      mockRepos.permit.search.mockResolvedValueOnce(mockSearchResult as never);

      const response = await permitService.searchPermitsService(
        TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR,
        TEST_CURRENT_CONTEXT,
        Initiative.HOUSING,
        { skip: 0, take: 10 }
      );

      expect(mockRepos.permit.search).toHaveBeenCalledWith(Initiative.HOUSING, { skip: 0, take: 10 }, undefined);
      expect(response).toStrictEqual(mockSearchResult);
    });

    it('scopes the search to the current user when scope:self', async () => {
      mockRepos.permit.search.mockResolvedValueOnce(mockSearchResult as never);

      await permitService.searchPermitsService(
        { ...TEST_CURRENT_AUTH_CONTEXT_NAVIGATOR, attributes: ['scope:self'] },
        TEST_CURRENT_CONTEXT,
        Initiative.HOUSING,
        { skip: 0, take: 10 }
      );

      expect(mockRepos.permit.search).toHaveBeenCalledWith(
        Initiative.HOUSING,
        { skip: 0, take: 10 },
        TEST_CURRENT_CONTEXT.userId
      );
    });
  });

  describe('upsertPermitService', () => {
    it('upserts permit without PEACH integration', async () => {
      mockRepos.permit.findFirst.mockResolvedValueOnce(null as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({} as never);

      const response = await permitService.upsertPermitService(
        TEST_PERMIT_1 as never,
        undefined,
        [],
        TEST_PERMIT_TYPE_1
      );

      expect(mockRepos.sourceSystemKind.list).not.toHaveBeenCalled();
      expect(mockRepos.permit.upsert).toHaveBeenCalledWith(
        { permitId: expect.any(String) },
        expect.objectContaining({ permitId: expect.any(String) }),
        expect.objectContaining({ permitId: expect.any(String) })
      );
      expect(response).toStrictEqual(TEST_PERMIT_1);
    });

    it('upserts permit tracking items when permitTrackingData is provided', async () => {
      mockRepos.permit.findFirst.mockResolvedValueOnce(null as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({} as never);
      upsertPermitTrackingSpy.mockResolvedValue(undefined as never);

      const trackingData = [{ permitTrackingId: 1, trackingId: 'track-1' }];

      await permitService.upsertPermitService(
        TEST_PERMIT_1 as never,
        undefined,
        trackingData as never,
        TEST_PERMIT_TYPE_1
      );

      expect(upsertPermitTrackingSpy).toHaveBeenCalledTimes(1);
      expect(upsertPermitTrackingSpy).toHaveBeenCalledWith(
        { permitTracking: mockRepos.permitTracking },
        expect.objectContaining({ permitTrackingId: 1, trackingId: 'track-1' })
      );
    });

    it('throws 400 when PEACH integrated but record summary is invalid', async () => {
      const integratedSystem = TEST_PERMIT_1.permitTracking![0].sourceSystemKind!;
      const trackingData = [{ trackingId: 'REC-123', sourceSystemKindId: integratedSystem.sourceSystemKindId }];

      getPiesRecordSpy.mockResolvedValueOnce({} as never);
      summarizePiesRecordSpy.mockReturnValueOnce(undefined as never);

      await expect(
        permitService.upsertPermitService(
          TEST_PERMIT_1 as never,
          undefined,
          trackingData,
          { ...TEST_PERMIT_TYPE_1, sourceSystem: PeachIntegratedSystem.VFCBC },
          [integratedSystem]
        )
      ).rejects.toThrow(new Problem(400, { detail: 'Invalid Peach record summary' }));

      expect(getPiesRecordSpy).toHaveBeenCalledTimes(1);
      expect(getPiesRecordSpy).toHaveBeenCalledWith('REC-123', PeachIntegratedSystem.VFCBC);
    });

    it('saves a status change without PEACH notifications when the record is not found', async () => {
      const integratedSystem = TEST_PERMIT_1.permitTracking![0].sourceSystemKind!;
      const trackingData = [{ trackingId: 'REC-123', sourceSystemKindId: integratedSystem.sourceSystemKindId }];
      const oldPermit = { ...TEST_PERMIT_1, state: 'SUBMITTED' };
      const newPermit = { ...TEST_PERMIT_1, state: 'APPROVED' };

      getPiesRecordSpy.mockRejectedValueOnce(
        new Problem(404, undefined, {
          extra: { peachError: { asset_id: 'REC-123', system_id: integratedSystem.sourceSystem } }
        })
      );
      mockRepos.permit.findFirst.mockResolvedValueOnce(oldPermit as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(newPermit as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(newPermit as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({ count: 0 } as never);
      upsertPermitTrackingSpy.mockResolvedValueOnce(undefined as never);

      const result = await permitService.upsertPermitService(
        newPermit as never,
        undefined,
        trackingData,
        { ...TEST_PERMIT_TYPE_1, sourceSystem: PeachIntegratedSystem.VFCBC },
        [integratedSystem]
      );

      expect(result).toStrictEqual(newPermit);
      expect(getPiesRecordSpy).toHaveBeenCalledTimes(1);
      expect(getPiesRecordSpy).toHaveBeenCalledWith('REC-123', PeachIntegratedSystem.VFCBC);
      expect(mockRepos.permit.upsert).toHaveBeenCalledTimes(1);
      expect(mockRepos.permit.upsert).toHaveBeenCalledWith(
        { permitId: newPermit.permitId },
        expect.objectContaining({ permitId: newPermit.permitId }),
        expect.objectContaining({ permitId: newPermit.permitId })
      );
      expect(upsertPermitTrackingSpy).toHaveBeenCalledTimes(1);
      expect(upsertPermitTrackingSpy).toHaveBeenCalledWith(
        { permitTracking: mockRepos.permitTracking },
        expect.objectContaining({ trackingId: 'REC-123', sourceSystemKindId: integratedSystem.sourceSystemKindId })
      );
      expect(summarizePiesRecordSpy).not.toHaveBeenCalled();
      expect(createPermitUpdateNoteSpy).not.toHaveBeenCalled();
      expect(preparePermitUpdateEmailsSpy).not.toHaveBeenCalled();
      expect(emailSpy).not.toHaveBeenCalled();
    });

    it('still prepares a notification for an explicit note when the PEACH record is not found', async () => {
      const integratedSystem = TEST_PERMIT_1.permitTracking![0].sourceSystemKind!;
      const trackingData = [{ trackingId: 'REC-123', sourceSystemKindId: integratedSystem.sourceSystemKindId }];
      getPiesRecordSpy.mockRejectedValueOnce(
        new Problem(404, undefined, {
          extra: { peachError: { asset_id: 'REC-123', system_id: integratedSystem.sourceSystem } }
        })
      );
      mockRepos.permit.findFirst.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({ count: 0 } as never);
      upsertPermitTrackingSpy.mockResolvedValueOnce(undefined as never);
      preparePermitUpdateEmailsSpy.mockResolvedValueOnce([]);

      await permitService.upsertPermitService(
        TEST_PERMIT_1 as never,
        [{ note: 'Manual update' }],
        trackingData,
        { ...TEST_PERMIT_TYPE_1, sourceSystem: PeachIntegratedSystem.VFCBC },
        [integratedSystem]
      );

      expect(getPiesRecordSpy).toHaveBeenCalledTimes(1);
      expect(getPiesRecordSpy).toHaveBeenCalledWith('REC-123', PeachIntegratedSystem.VFCBC);
      expect(createPermitUpdateNoteSpy).toHaveBeenCalledTimes(1);
      expect(createPermitUpdateNoteSpy).toHaveBeenCalledWith(expect.anything(), TEST_PERMIT_1, 'Manual update');
      expect(preparePermitUpdateEmailsSpy).toHaveBeenCalledTimes(1);
      expect(preparePermitUpdateEmailsSpy).toHaveBeenCalledWith(
        expect.anything(),
        TEST_PERMIT_1,
        false,
        TEST_PERMIT_NOTE_1.note
      );
    });

    it.each([
      ['other PEACH 404s', new Problem(404)],
      ['incomplete PEACH 404s', new Problem(404, undefined, { extra: { peachError: { asset_id: 'REC-123' } } })],
      [
        'PEACH server errors',
        new Problem(500, undefined, { extra: { peachError: { asset_id: 'REC-123', system_id: 'ITSM-6117' } } })
      ]
    ])('does not save on %s', async (_description, error) => {
      const integratedSystem = TEST_PERMIT_1.permitTracking![0].sourceSystemKind!;
      const trackingData = [{ trackingId: 'REC-123', sourceSystemKindId: integratedSystem.sourceSystemKindId }];
      getPiesRecordSpy.mockRejectedValueOnce(error);

      await expect(
        permitService.upsertPermitService(
          TEST_PERMIT_1 as never,
          undefined,
          trackingData,
          { ...TEST_PERMIT_TYPE_1, sourceSystem: PeachIntegratedSystem.VFCBC },
          [integratedSystem]
        )
      ).rejects.toBe(error);

      expect(getPiesRecordSpy).toHaveBeenCalledTimes(1);
      expect(getPiesRecordSpy).toHaveBeenCalledWith('REC-123', PeachIntegratedSystem.VFCBC);
      expect(mockRepos.permit.upsert).not.toHaveBeenCalled();
    });

    it('calls preparePermitUpdateEmails for integrated permits on status changes even w/ empty note', async () => {
      const integratedSystem = TEST_PERMIT_1.permitTracking![0].sourceSystemKind!;
      const trackingData = [{ trackingId: 'REC-123', sourceSystemKindId: integratedSystem.sourceSystemKindId }];
      const oldPermit = { ...TEST_PERMIT_1, state: 'SUBMITTED', stage: 'APPLICATION_SUBMISSION' };
      const newPermit = { ...TEST_PERMIT_1, state: 'APPROVED', stage: 'DECISION' };

      getPiesRecordSpy.mockResolvedValueOnce({} as never);
      summarizePiesRecordSpy.mockReturnValueOnce({} as never);

      mockRepos.permit.findFirst.mockResolvedValueOnce(oldPermit as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(newPermit as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(newPermit as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({} as never);
      preparePermitUpdateEmailsSpy.mockResolvedValueOnce([]);

      await permitService.upsertPermitService(
        newPermit as never,
        [{ permitId: newPermit.permitId, note: '   ' } as never], // Empty/whitespace note
        trackingData,
        { ...TEST_PERMIT_TYPE_1, sourceSystem: PeachIntegratedSystem.VFCBC },
        [integratedSystem]
      );

      expect(getPiesRecordSpy).toHaveBeenCalledTimes(1);
      expect(getPiesRecordSpy).toHaveBeenCalledWith('REC-123', PeachIntegratedSystem.VFCBC);
      expect(createPermitUpdateNoteSpy).toHaveBeenCalledTimes(1);
      expect(createPermitUpdateNoteSpy).toHaveBeenCalledWith(expect.anything(), newPermit, undefined);
      expect(preparePermitUpdateEmailsSpy).toHaveBeenCalledTimes(1);
      expect(preparePermitUpdateEmailsSpy).toHaveBeenCalledWith(
        expect.anything(),
        newPermit,
        false,
        TEST_PERMIT_NOTE_1.note
      );
    });

    it('calls preparePermitUpdateEmails when status changed', async () => {
      const oldPermit = { ...TEST_PERMIT_1, state: 'APPROVED' };
      const newPermit = { ...TEST_PERMIT_1, state: 'REJECTED' };

      mockRepos.permit.findFirst.mockResolvedValueOnce(oldPermit as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(newPermit as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({ count: 0 } as never);
      preparePermitUpdateEmailsSpy.mockResolvedValueOnce([]);

      await permitService.upsertPermitService(
        newPermit as never,
        [{ permitId: TEST_PERMIT_1.permitId, note: 'Status changed' } as never],
        [],
        TEST_PERMIT_TYPE_1
      );

      expect(preparePermitUpdateEmailsSpy).toHaveBeenCalled();
    });

    it('sends the prepared emails once the transaction has committed', async () => {
      const preparedEmail = { to: ['proponent@example.com'] };
      let inTransaction = false;
      let sentInTransaction: boolean | undefined;

      vi.mocked(unitOfWork.execute).mockImplementationOnce(async (fn) => {
        inTransaction = true;
        try {
          return await fn(mockRepos as never, prismaTxMock as never);
        } finally {
          inTransaction = false;
        }
      });
      mockRepos.permit.findFirst.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({ count: 0 } as never);
      preparePermitUpdateEmailsSpy.mockResolvedValueOnce([preparedEmail] as never);
      emailSpy.mockImplementationOnce(async () => {
        sentInTransaction = inTransaction;
        return {} as never;
      });

      await permitService.upsertPermitService(
        TEST_PERMIT_1 as never,
        [{ permitId: TEST_PERMIT_1.permitId, note: 'A note' } as never],
        [],
        TEST_PERMIT_TYPE_1
      );

      expect(emailSpy).toHaveBeenCalledWith(preparedEmail);
      expect(sentInTransaction).toBe(false);
    });

    it('returns the saved permit when sending a notification email fails', async () => {
      const preparedEmails = [{ to: ['one@example.com'] }, { to: ['two@example.com'] }];

      mockRepos.permit.findFirst.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({ count: 0 } as never);
      preparePermitUpdateEmailsSpy.mockResolvedValueOnce(preparedEmails as never);
      emailSpy.mockRejectedValueOnce(new Error('Unable to start a transaction in the given time'));

      const response = await permitService.upsertPermitService(
        TEST_PERMIT_1 as never,
        [{ permitId: TEST_PERMIT_1.permitId, note: 'A note' } as never],
        [],
        TEST_PERMIT_TYPE_1
      );

      expect(response).toStrictEqual(TEST_PERMIT_1);
      expect(emailSpy).toHaveBeenCalledTimes(2);
    });

    it('does not call preparePermitUpdateEmails when note is empty and status unchanged', async () => {
      mockRepos.permit.findFirst.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.upsert.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permit.findUniqueOrThrow.mockResolvedValueOnce(TEST_PERMIT_1 as never);
      mockRepos.permitTracking.deleteMany.mockResolvedValueOnce({ count: 0 } as never);

      await permitService.upsertPermitService(
        TEST_PERMIT_1 as never,
        [{ permitId: TEST_PERMIT_1.permitId, note: '  ' } as never],
        [],
        TEST_PERMIT_TYPE_1
      );

      expect(createPermitUpdateNoteSpy).not.toHaveBeenCalled();
      expect(preparePermitUpdateEmailsSpy).not.toHaveBeenCalled();
    });
  });
});
