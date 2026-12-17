import pLimit from 'p-limit';

import { listPeachIntegratedPermits } from './permit.ts';
import { PiesOnHold } from '#src/db/codes/enums';
import { generateUpdateStamps } from '#src/db/utils/utils';
import { getPiesRecord } from '#src/external/peach';
import { parsePiesRecords, summarizePiesRecord } from '#src/parsers/peach';
import { PeachIntegratedSystem } from '#src/utils/enums/permit';
import { combineDateTime, compareDates, omit, Problem } from '#src/utils/index';
import { getLogger } from '#src/utils/log';

import type { PermitStage, PermitState } from '#src/db/codes/enums';
import type { Repositories } from '#src/db/unitOfWork';
import type {
  PeachSummaryResponse,
  PeachSystemRecordPermit,
  Permit,
  PermitTracking,
  PiesRecord,
  SourceSystemKind,
  UpdatedPermitWithNote
} from '#types';

const log = getLogger(import.meta.filename);
const limit = pLimit(5);

/**
 * Tracking priority for which tracking ids to use, priority is inferred by order of array
 */
const PEACH_TRACKING_PRIORITY = [
  PeachIntegratedSystem.TANTALIS,
  PeachIntegratedSystem.WMA,
  PeachIntegratedSystem.VFCBC,
  PeachIntegratedSystem.ATS
];

/**
 * Applies fetched PEACH data to PCNS permits, returns a list of permits used for sending update notifications, db
 * write only
 * @param repositories - The required repositories
 * @param systemRecordPermits - Permits and their PEACH tracking record id/system
 * @param parsedRecords - Parsed PEACH summaries keyed by systemId + recordId
 * @returns Array of updated permits
 */
export const applyPeachUpdates = async (
  repositories: Pick<Repositories, 'permit'>,
  systemRecordPermits: PeachSystemRecordPermit[],
  parsedRecords: Record<string, PeachSummaryResponse>
): Promise<UpdatedPermitWithNote[]> => {
  const pendingUpdates: {
    cleanedPermit: Omit<Permit, 'activity' | 'permitNote' | 'permitTracking' | 'permitType'>;
    note?: string;
    notify: boolean;
  }[] = [];

  for (const systemRecordPermit of systemRecordPermits) {
    const { recordId, systemId, permit: pcnsPermit } = systemRecordPermit;
    const systemRecordId = systemId + recordId;
    const peachSummary = parsedRecords[systemRecordId];

    if (!peachSummary) continue;

    const peachSubmittedDatetime = combineDateTime(peachSummary.submittedDate, peachSummary.submittedTime);
    const peachDecisionDatetime = combineDateTime(peachSummary.decisionDate, peachSummary.decisionTime);
    const peachStatusChangedDatetime = combineDateTime(
      peachSummary.statusLastChanged,
      peachSummary.statusLastChangedTime
    );
    const peachConsultationStartDatetime = combineDateTime(
      peachSummary.consultationStartDate,
      peachSummary.consultationStartTime
    );
    const peachConsultationEndDatetime = combineDateTime(
      peachSummary.consultationEndDate,
      peachSummary.consultationEndTime
    );

    const pcnsSubmittedDatetime = combineDateTime(pcnsPermit.submittedDate, pcnsPermit.submittedTime);
    const pcnsDecisionDatetime = combineDateTime(pcnsPermit.decisionDate, pcnsPermit.decisionTime);
    const pcnsStatusChangedDatetime = combineDateTime(pcnsPermit.statusLastChanged, pcnsPermit.statusLastChangedTime);
    const pcnsLastVerifiedDatetime = combineDateTime(pcnsPermit.statusLastVerified, pcnsPermit.statusLastVerifiedTime);
    const pcnsConsultationStartDatetime = combineDateTime(
      pcnsPermit.consultationStartDate,
      pcnsPermit.consultationStartTime
    );
    const pcnsConsultationEndDatetime = combineDateTime(pcnsPermit.consultationEndDate, pcnsPermit.consultationEndTime);

    // Check differentials for PEACH vs PCNS status data
    const submittedDatesEqual = compareDates(peachSubmittedDatetime, pcnsSubmittedDatetime) === 0;
    const decisionDatesEqual = compareDates(peachDecisionDatetime, pcnsDecisionDatetime) === 0;
    const lastChangedDatesEqual = compareDates(peachStatusChangedDatetime, pcnsStatusChangedDatetime) === 0;
    const consultationStartDatesEqual =
      compareDates(peachConsultationStartDatetime, pcnsConsultationStartDatetime) === 0;
    const consultationEndDatesEqual = compareDates(peachConsultationEndDatetime, pcnsConsultationEndDatetime) === 0;
    const stagesEqual = peachSummary.stage === (pcnsPermit.stage as PermitStage);
    const statesEqual = peachSummary.state === (pcnsPermit.state as PermitState);
    const onHoldCodesEqual = peachSummary.onHoldCode === pcnsPermit.onHoldCode;

    const stageOrStateHasDiff = !stagesEqual || !statesEqual;
    const hasDiff =
      stageOrStateHasDiff ||
      !onHoldCodesEqual ||
      !submittedDatesEqual ||
      !decisionDatesEqual ||
      !lastChangedDatesEqual ||
      !consultationStartDatesEqual ||
      !consultationEndDatesEqual;

    if (!hasDiff) continue;

    pcnsPermit.stage = peachSummary.stage;
    pcnsPermit.state = peachSummary.state;
    pcnsPermit.onHoldCode = peachSummary.onHoldCode ?? null;

    pcnsPermit.submittedDate = peachSummary.submittedDate;
    pcnsPermit.submittedTime = peachSummary.submittedTime;

    pcnsPermit.decisionDate = peachSummary.decisionDate;
    pcnsPermit.decisionTime = peachSummary.decisionTime;

    pcnsPermit.statusLastChanged = peachSummary.statusLastChanged;
    pcnsPermit.statusLastChangedTime = peachSummary.statusLastChangedTime;

    pcnsPermit.consultationStartDate = peachSummary.consultationStartDate;
    pcnsPermit.consultationStartTime = peachSummary.consultationStartTime;

    pcnsPermit.consultationEndDate = peachSummary.consultationEndDate;
    pcnsPermit.consultationEndTime = peachSummary.consultationEndTime;

    // Only update pcns' last verified date if current value is before peach status change
    const lastVerifiedBeforeStatusChange = compareDates(pcnsLastVerifiedDatetime, peachStatusChangedDatetime) < 0;

    if (lastVerifiedBeforeStatusChange) {
      pcnsPermit.statusLastVerified = peachSummary.statusLastChanged;
      pcnsPermit.statusLastVerifiedTime = peachSummary.statusLastChangedTime;
    }

    const { updatedBy, updatedAt } = generateUpdateStamps(undefined);
    pcnsPermit.updatedAt = updatedAt;
    pcnsPermit.updatedBy = updatedBy;

    const cleanedPermit = omit(pcnsPermit, ['activity', 'permitNote', 'permitTracking', 'permitType']);
    const applicantRequestedHold = !onHoldCodesEqual && peachSummary.onHoldCode === PiesOnHold.APPLICANT_REQUEST;
    let note: string | undefined = undefined;

    if (applicantRequestedHold) {
      note = 'This application has been placed on hold at the applicant’s request';
    }

    // For notifications, only return permits that have had a status change or is now on hold by applicant's request.
    pendingUpdates.push({ cleanedPermit, note, notify: stageOrStateHasDiff || applicantRequestedHold });
  }

  const upsertedPermits = await Promise.all(
    pendingUpdates.map(({ cleanedPermit }) =>
      repositories.permit.upsert({ permitId: cleanedPermit.permitId }, cleanedPermit, cleanedPermit)
    )
  );

  return pendingUpdates.flatMap(({ note, notify }, i) => (notify ? [{ permit: upsertedPermits[i], note }] : []));
};

/**
 * Fetches and parses PEACH records for the given tracking records, external calls only
 * @param systemRecordPermits - Permits and their PEACH tracking record id/system
 * @returns Parsed PEACH summaries keyed by systemId + recordId
 */
export const fetchPeachRecords = async (
  systemRecordPermits: PeachSystemRecordPermit[]
): Promise<Record<string, PeachSummaryResponse>> => {
  // Uses rate limiting with p-limit to avoid overwhelming PEACH with requests, limit is set to 5.
  const results = await Promise.allSettled(
    systemRecordPermits.map((srp) => limit(() => getPiesRecord(srp.recordId, srp.systemId)))
  );

  const records: PiesRecord[] = [];
  const errors: { index: number; reason: unknown }[] = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') records.push(result.value);
    else errors.push({ index: index, reason: result.reason });
  });

  log.verbose('PEACH fetch summary', {
    total: results.length,
    fetched: records.length,
    errored: errors.length
  });

  if (errors.length) {
    for (const error of errors) {
      const { recordId, systemId } = systemRecordPermits[error.index];
      log.warn('PEACH fetch call error:', { recordId, systemId, error: error.reason });
    }
  }

  return parsePiesRecords(records);
};

/**
 * Finds the permit tracking with the highest priority, used for fetching PEACH data
 * @param permitTrackings Array of permit tracking objects
 * @param sourceSystemKinds Optional array of source system kinds for additional context
 * @returns The highest priority tracker
 */
export const findPriorityPermitTracking = (
  permitTrackings: PermitTracking[] | undefined,
  sourceSystemKinds?: SourceSystemKind[]
): PermitTracking | undefined => {
  let permitTracking: PermitTracking | undefined;
  let priorityIndex = PEACH_TRACKING_PRIORITY.length;

  if (!permitTrackings || permitTrackings.length === 0) return permitTracking;
  // Prioritize which PEACH integrated permit tracking to use
  for (const pt of permitTrackings) {
    const sourceSystemKind =
      pt.sourceSystemKind ?? sourceSystemKinds?.find((ssk) => ssk.sourceSystemKindId === pt.sourceSystemKindId);

    if (!pt.trackingId || !sourceSystemKind?.integrated) continue;

    const { sourceSystem } = sourceSystemKind;

    const index = PEACH_TRACKING_PRIORITY.indexOf(sourceSystem as PeachIntegratedSystem);
    if (index === -1) continue;

    if (index > priorityIndex) continue;

    permitTracking = { ...pt, sourceSystemKind };

    priorityIndex = index;
  }

  return permitTracking;
};

/**
 * Finds PCNS permits that are PEACH integrated and their highest priority tracking record, db read only
 * @param repositories - The required repositories
 * @returns Array of permits with their PEACH tracking record id/system
 */
export const getPeachTrackingRecords = async (
  repositories: Pick<Repositories, 'permit'>
): Promise<PeachSystemRecordPermit[]> => {
  // Only fetch permits that have a peach integrated system permit type
  const peachIntegratedPermits = await listPeachIntegratedPermits({ permit: repositories.permit });

  // Find the highest priority system record for each permit.
  return peachIntegratedPermits.flatMap((permit) => {
    const permitTracking = findPriorityPermitTracking(permit.permitTracking);

    const recordId = permitTracking?.trackingId;
    const systemId = permitTracking?.sourceSystemKind?.sourceSystem;

    return recordId && systemId ? [{ recordId, systemId, permit }] : [];
  });
};

/**
 * Checks whether the given source system or source system kind ID corresponds to a PEACH-integrated source system.
 * @param sourceSystem The source system id or source system kind id to check
 * @param sourceSystemKinds Array of source system kinds for context
 * @returns True if the source system is PEACH integrated, false otherwise
 */
export const isPeachIntegratedAuthSourceSystem = (
  sourceSystem: number | string,
  sourceSystemKinds: SourceSystemKind[]
): boolean => {
  const hasIntegratedSourceSystemKind = sourceSystemKinds.some(
    (ssk) => ssk.integrated && (ssk.sourceSystem === sourceSystem || ssk.sourceSystemKindId === sourceSystem)
  );
  return hasIntegratedSourceSystemKind;
};

/**
 * Validates the PEACH record referenced by an integrated permit tracking record.
 * @param permitTracking - Permit tracking record containing the PEACH record ID and source system.
 * @returns True when the PEACH record has a valid summary, or false when the PEACH record is not found.
 * False indicates that validation was skipped.
 * @throws {Error} If the record summary is invalid or PEACH returns any other error.
 */
export const validatePeachPermitTracking = async (permitTracking: PermitTracking): Promise<boolean> => {
  let peachRecord: PiesRecord | undefined;
  try {
    peachRecord = await getPiesRecord(permitTracking.trackingId!, permitTracking.sourceSystemKind!.sourceSystem);
  } catch (error) {
    if (!(error instanceof Problem) || error.status !== 404) throw error;
    const peachError = error.toObject().extra?.peachError;
    if (peachError?.asset_id && peachError?.system_id) {
      log.warn('PEACH record not found; skipping PEACH validation', { permitId: permitTracking.permitId });
      return false;
    } else {
      throw error;
    }
  }

  const peachSummary = summarizePiesRecord(peachRecord);
  if (!peachSummary) throw new Problem(400, { detail: 'Invalid Peach record summary' });
  return true;
};
